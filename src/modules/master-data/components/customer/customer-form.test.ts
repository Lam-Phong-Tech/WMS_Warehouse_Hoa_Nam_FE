import { describe, expect, it } from "vitest";
import type {
  Customer,
  CustomerFormOptions,
  MisaPartner,
} from "@/modules/master-data/services/customer.service";
import type { CustomerCopy } from "@/modules/master-data/pages/customer-copy";
import {
  applyPartner,
  blankForm,
  formToPayload,
  tabOfField,
  toIsoDate,
  typeDate,
  validateForm,
} from "./customer-form";

const options: CustomerFormOptions = {
  next_code: "KH00009",
  groups: [],
  payment_terms: [],
  sales_users: [],
  receivable_accounts: [{ number: "131", name: "Phải thu" }],
  payable_accounts: [{ number: "331", name: "Phải trả" }],
};
/** Mỗi câu chữ trả về đúng tên khoá của nó. */
const copy = new Proxy({}, { get: (_t, key) => key }) as CustomerCopy;
const partner: MisaPartner = {
  amis_id: "p-1",
  code: "KH00500",
  name: "Công ty Đông Á",
  inactive: false,
  kind: "ORGANIZATION",
  is_vendor: true,
  tax_code: "0109000012",
  address: "5 Trần Phú",
  landline: "02438123456",
  phone: "0912345678",
  contact_name: "Anh Bình",
  credit_days: 30,
  credit_limit: 70000000,
  delivery_address: "Kho Đông Anh",
  group: null,
  customer: null,
};

describe("form khách hàng", () => {
  it("báo lỗi đúng ô và bỏ qua ô của loại hình không chọn", () => {
    const form = blankForm(options);
    expect(validateForm({ ...form, code: " " }, copy)).toEqual({
      code: "errCode",
      name: "errName",
      recipient_type: "errType",
    });
    const filled = {
      ...form,
      name: "A",
      recipient_type: "AGENCY" as const,
      tax_code: "123",
      invoice_email: "a@b.vn; sai",
      id_number: "123",
    };
    expect(validateForm(filled, copy)).toEqual({
      tax_code: "errTax",
      invoice_email: "errEmails",
    });
    expect(validateForm({ ...filled, kind: "INDIVIDUAL" }, copy)).toEqual({
      tax_code: "errTax",
      id_number: "errIdNumber",
    });
    expect(tabOfField("invoice_email", "ORGANIZATION")).toBe("contact");
    expect(tabOfField("landline", "ORGANIZATION")).toBeNull();
  });

  it("chỉ gửi ô đang thấy: không lẫn dữ liệu tổ chức và cá nhân", () => {
    const form = {
      ...blankForm(options),
      name: " Khách A ",
      recipient_type: "AGENCY" as const,
      website: "a.vn",
      id_number: "001099000001",
      credit_limit: "50000000",
      delivery_addresses: ["Kho 1", " "],
    };
    expect(formToPayload(form, null)).toMatchObject({
      code: "KH00009",
      name: "Khách A",
      website: "a.vn",
      id_number: null,
      credit_limit: 50000000,
      credit_days: null,
      receivable_account: "131",
      payable_account: null,
      bank_accounts: [],
      delivery_addresses: ["Kho 1"],
    });
    expect(
      formToPayload({ ...form, kind: "INDIVIDUAL", is_vendor: true }, null),
    ).toMatchObject({
      website: null,
      id_number: "001099000001",
      payable_account: "331",
    });
  });

  it("giữ mã thị trường cũ khi người dùng không đổi ô đó", () => {
    const original = { market: "MIEN_BAC", region: null } as Customer;
    const form = { ...blankForm(options), market: "Miền Bắc" };
    expect(formToPayload(form, original).market).toBe("MIEN_BAC");
    expect(
      formToPayload({ ...form, market: "Miền Nam" }, original).market,
    ).toBe("Miền Nam");
  });

  it("lấy từ MISA: thêm mới thì điền hết, đang sửa thì chỉ bổ sung ô trống", () => {
    const created = applyPartner(blankForm(options), "HN", partner, {
      editing: false,
      codeLocked: false,
    });
    expect(created).toMatchObject({
      code: "KH00500",
      name: "Công ty Đông Á",
      is_vendor: true,
      credit_days: "30",
      delivery_addresses: ["Kho Đông Anh"],
      misa: [{ connection: "HN", amis_id: "p-1", state: "LINKED" }],
    });
    const edited = applyPartner(
      { ...blankForm(options), code: "KH00001", name: "Tên trên WMS" },
      "HN",
      partner,
      { editing: true, codeLocked: true },
    );
    expect(edited).toMatchObject({
      code: "KH00001",
      name: "Tên trên WMS",
      phone: "0912345678",
    });
  });

  it("ngày cấp: tự thêm dấu gạch, từ chối ngày không có thật hoặc ở tương lai", () => {
    expect(typeDate("31052024")).toBe("31/05/2024");
    expect(toIsoDate("31/05/2024", "2026-12-25")).toBe("2024-05-31");
    expect(toIsoDate("31/02/2024", "2026-12-25")).toBeNull();
    expect(toIsoDate("26/12/2026", "2026-12-25")).toBeNull();
  });
});
