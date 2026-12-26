import { describe, expect, it } from "vitest";
import { bucketsOf, sum } from "@/modules/reports/kit/report-scale";
import {
  buildWarrantyParts,
  buildWarrantyProgress,
  buildWarrantyRows,
  customerNamesOf,
  filterWarrantyRows,
  partNamesOf,
  postedPartIssues,
  stageOf,
  stockByCode,
} from "./warranty-report-model";

const { buckets } = bucketsOf({ from: "2026-12-20", to: "2026-12-26" });
const TODAY = "2026-12-26";

const row = (
  id: string,
  received: string,
  due: string | null,
  status: string,
  model: string,
  components: string,
  customer = "N*** A***",
) => ({
  warranty_case_id: id,
  case_no: `BH-${id}`,
  serial_number: `S${id}`,
  model,
  sku_name: `Tên ${model}`,
  status,
  received_at: `${received}T09:00:00+07:00`,
  estimated_completion_date: due,
  components_issued: components,
  customer_name: customer,
});

const PAYLOAD = {
  rows: [
    row("1", "2026-12-26", "2026-12-29", "RECEIVED", "JZ", "Chưa xuất"),
    row("2", "2026-12-21", "2026-12-24", "REPAIRING", "ZK", "CAP × 1"),
    row("3", "2026-12-23", "2026-12-26", "CHECKING", "PL", "PIN × 1"),
    row("4", "2026-12-20", "2026-12-23", "COMPLETED", "ZC", "CAP × 1; SAC × 1"),
    row("5", "2026-12-20", "2026-12-23", "RETURNED", "JZ", "PIN × 2"),
    row("6", "2026-12-22", null, "REPAIRING", "JZ", "Chưa xuất"),
    row("7", "2026-12-22", "2026-12-23", "CANCELLED", "JZ", "Chưa xuất"),
    row("8", "2026-12-24", "2027-01-10", "REPAIRING", "SM", "3"),
  ],
};

const build = () =>
  buildWarrantyRows(PAYLOAD, {
    today: TODAY,
    partNames: partNamesOf({
      rows: [{ sku_code: "PIN", sku_name: "Pin 20V" }],
    }),
    customerNames: new Map([["1", "Khách A"]]),
    mask: (name) => name,
  });

describe("phiếu bảo hành", () => {
  it("xếp trạng thái máy chủ vào ba cột, phiếu hủy đứng riêng", () => {
    expect(["RECEIVED", "CHECKING", "REPAIRING"].map(stageOf)).toEqual([
      "waiting",
      "processing",
      "processing",
    ]);
    expect(["COMPLETED", "RETURNED"].map(stageOf)).toEqual(["done", "done"]);
    expect(stageOf("CANCELLED")).toBe("cancelled");
  });

  it("tính hạn theo ngày làm việc và không đo hạn của phiếu đã xong", () => {
    const rows = build();
    expect(rows.map((item) => item.due)).toEqual([
      "soon",
      "overdue",
      "today",
      null,
      null,
      "none",
      null,
      "later",
    ]);
    expect(rows[1].daysLeft).toBe(-2);
  });

  it("các khối của tab Tiến độ cộng lại bằng số phiếu", () => {
    const rows = build();
    const data = buildWarrantyProgress(rows, buckets);
    expect(sum(data.received)).toBe(rows.length);
    expect(sum(data.customers.map((item) => item.value))).toBe(rows.length);
    expect(sum(data.due.map((item) => item.count))).toBe(data.open);
    expect(
      data.waiting.length +
        data.processing.length +
        data.done.length +
        data.cancelled,
    ).toBe(rows.length);
    expect(data.customers).toEqual([
      { name: "", value: 7 },
      { name: "Khách A", value: 1 },
    ]);
    expect(data.list.map((item) => item.id)).toEqual([
      "2",
      "3",
      "1",
      "8",
      "6",
      "5",
      "4",
      "7",
    ]);
    expect(data.processing.map((item) => item.id)).toEqual([
      "2",
      "3",
      "8",
      "6",
    ]);
    expect([data.processingOverdue, data.processingToday]).toEqual([1, 1]);
  });

  it("lọc theo chữ và theo nhóm hạn", () => {
    const rows = build();
    expect(filterWarrantyRows(rows, "pin 20v", "").map((r) => r.id)).toEqual([
      "3",
      "5",
    ]);
    expect(filterWarrantyRows(rows, "", "overdue").map((r) => r.id)).toEqual([
      "2",
    ]);
  });

  it("chỉ lấy tên khách có trong danh sách hồ sơ", () => {
    const names = customerNamesOf([
      { warranty_case_id: "1", customer_name: "Khách A" },
      { warranty_case_id: "2", customer_name: "" },
    ]);
    expect([...names]).toEqual([["1", "Khách A"]]);
  });
});

describe("linh kiện đã dùng", () => {
  const issues = postedPartIssues([
    { warranty_case_id: "2", status: "POSTED", posted_at: "2026-12-25" },
    { warranty_case_id: "3", status: "POSTED", posted_at: "2026-12-26" },
    { warranty_case_id: "4", status: "POSTED", posted_at: "2026-12-21" },
    { warranty_case_id: "4", status: "POSTED", posted_at: "2026-12-22" },
    { warranty_case_id: "5", status: "POSTED", posted_at: "2027-01-02" },
    { warranty_case_id: "8", status: "POSTED", posted_at: "2026-12-24" },
    { warranty_case_id: "8", status: "DRAFT", posted_at: "2026-12-25" },
  ]);

  it("bảng, thanh theo sản phẩm và danh sách phiếu cùng một tổng", () => {
    const data = buildWarrantyParts(build(), buckets, {
      issues,
      stock: stockByCode({
        rows: [
          { product_code: "PIN", on_hand_qty: 50 },
          { product_code: "PIN", on_hand_qty: 8 },
          { product_code: "CAP", on_hand_qty: 47 },
        ],
      }),
    });
    expect(data.total).toBe(9);
    expect(sum(data.parts.map((item) => item.qty))).toBe(data.total);
    expect(sum(data.skus.map((item) => item.total))).toBe(data.total);
    expect(data.used).toHaveLength(5);
    expect(data.parts.find((item) => item.code === "PIN")).toMatchObject({
      name: "Pin 20V",
      qty: 3,
      cases: 2,
      stock: 58,
      topSku: "JZ",
    });
    // Có dòng không rõ mã linh kiện thì không cộng tồn.
    expect(data.stockTotal).toBeNull();
  });

  it("phần không xếp được vào ngày vẫn được đếm riêng", () => {
    const { daily, total } = buildWarrantyParts(build(), buckets, { issues });
    // Phiếu 4 xuất hai ngày khác nhau, phiếu 5 xuất sau kỳ.
    expect(daily?.values).toEqual([0, 0, 0, 0, 3, 1, 1]);
    expect(daily?.unplaced).toBe(4);
    expect(sum(daily?.values ?? []) + (daily?.unplaced ?? 0)).toBe(total);
  });

  it("không có quyền xem phiếu xuất và tồn thì bỏ trống, không trả 0", () => {
    const data = buildWarrantyParts(build(), buckets);
    expect(data.daily).toBeNull();
    expect(data.parts.every((item) => item.stock === null)).toBe(true);
  });
});
