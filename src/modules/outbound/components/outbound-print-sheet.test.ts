import { describe, expect, it } from "vitest";
import type { OutboundDetail } from "@/modules/outbound/services/alignedOutboundService";
import type { SheetCell } from "@/shared/print/print-sheet";
import {
  buildOutboundPrintSheet,
  type OutboundPrintTemplate,
} from "./outbound-print-sheet";

const match = (
  id: number,
  cartonCode: string | null,
  status = "POSTED",
  lineId = "l1",
) => ({
  id: String(id),
  lineId,
  skuId: "s1",
  serialNumber: `SN${id}`,
  cartonCode,
  quantity: 1,
  status,
});
const detail = (status = "POSTED", itemMatches: unknown[] = []) =>
  ({
    document: {
      code: "PX-01",
      date: "2026-12-13",
      status,
      recipientName: "Cửa hàng Minh Phát",
      recipientAddress: "Cầu Giấy, Hà Nội",
      warehouseLabel: "KHO-HN - Kho Hà Nội",
    },
    lines: [
      {
        id: "l1",
        skuCode: "MB-750",
        skuName: "Máy bơm nước",
        unit: "Cái",
        expected: 5,
        scanned: 4,
      },
    ],
    itemMatches,
  }) as unknown as OutboundDetail;
const scanned = [
  match(1, "T01"),
  match(2, "T01"),
  match(3, "T02"),
  match(4, null),
  match(5, "T09", "REMOVED"),
];
const sheet = (
  template: OutboundPrintTemplate,
  status?: string,
  matches: unknown[] = scanned,
) => buildOutboundPrintSheet(detail(status, matches), template);
const texts = (row: SheetCell[]) =>
  row.map((cell) => cell.items?.join(" ") ?? cell.text);
const heads = (template: OutboundPrintTemplate) =>
  sheet(template)
    .head.flat()
    .map((cell) => cell.text);

describe("mẫu in phiếu xuất kho", () => {
  it("có tên công ty, tên khách hàng, địa chỉ ngay bên dưới và không viết tắt đơn vị tính", () => {
    const { company, facts } = sheet("ACTUAL");
    expect(company).toBe("CÔNG TY CỔ PHẦN THƯƠNG MẠI ĐIỆN MÁY HOA NAM");
    expect(facts.map((fact) => fact.label)).toEqual([
      "Tên khách hàng:",
      "Địa chỉ:",
      "Xuất tại kho:",
      "Lý do xuất:",
    ]);
    expect(heads("ACTUAL")).toContain("Đơn vị tính");
  });

  it("số lượng chia thùng và chiếc, có dòng cộng; mã đã gỡ không tính vào số thùng", () => {
    const { body, sums } = sheet("ACTUAL");
    expect(body.map(texts)).toEqual([
      ["1", "MB-750", "Máy bơm nước", "Cái", "2", "5", "4", ""],
    ]);
    expect(texts(sums[0])).toEqual(["Cộng", "2", "5", "4", ""]);
  });

  it("chưa xuất thì để trống số thực xuất, chưa quét thì để trống số thùng", () => {
    expect(texts(sheet("ACTUAL", "SCANNING", []).body[0]).slice(4)).toEqual([
      "",
      "5",
      "",
      "",
    ]);
  });

  it("mẫu không thực xuất bỏ hẳn cột đó", () => {
    expect(heads("PLAIN")).not.toContain("Thực xuất");
    const { body, columns } = sheet("PLAIN");
    expect(body[0]).toHaveLength(columns.length);
    expect(texts(body[0]).slice(4)).toEqual(["2", "5", ""]);
  });

  it("mẫu kèm serial: từng thùng nằm ngay dưới sản phẩm, số chiếc thẳng cột", () => {
    expect(sheet("CODES").body.map(texts)).toEqual([
      ["1", "MB-750", "Máy bơm nước", "Cái", "2", "5", "4", ""],
      ["", "T01", "SN1 SN2", "1", "2", "2", ""],
      ["", "T02", "SN3", "1", "1", "1", ""],
      ["", "Hàng lẻ", "SN4", "", "1", "1", ""],
    ]);
  });

  it("thùng quá nhiều serial thì tách dòng, số lượng chỉ ghi ở dòng đầu", () => {
    const many = Array.from({ length: 30 }, (_, index) => match(index, "T01"));
    const rows = sheet("CODES", "POSTED", many).body.slice(1);
    expect(rows.map((row) => row[2].items?.length)).toEqual([24, 6]);
    expect(rows.map((row) => row[4].text)).toEqual(["30", ""]);
    expect(rows[1][1].text).toBe("(tiếp theo)");
  });
});
