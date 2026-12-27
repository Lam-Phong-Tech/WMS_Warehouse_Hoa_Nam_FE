import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { OutboundDetail } from "@/modules/outbound/services/alignedOutboundService";
import {
  OutboundIssuePrintDocument,
  type OutboundPrintVariant,
} from "./OutboundIssuePrintDocument";

const match = (id: string, cartonCode: string | null, status = "POSTED") => ({
  id,
  lineId: "l1",
  skuId: "s1",
  serialNumber: `SN-${id}`,
  cartonCode,
  quantity: 1,
  status,
});
const detail = (status = "POSTED") =>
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
    itemMatches: [
      match("1", "T01"),
      match("2", "T01"),
      match("3", "T02"),
      match("4", null),
      match("5", "T09", "REMOVED"),
    ],
  }) as unknown as OutboundDetail;
const show = (variant?: OutboundPrintVariant, status?: string) =>
  render(
    <OutboundIssuePrintDocument detail={detail(status)} variant={variant} />,
  );
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
const lineTable = () => screen.getAllByRole("table")[0];

describe("mẫu in phiếu xuất kho", () => {
  it("có tên công ty, tên khách hàng, địa chỉ ngay bên dưới và không viết tắt đơn vị tính", () => {
    show();
    screen.getByText("CÔNG TY CỔ PHẦN THƯƠNG MẠI ĐIỆN MÁY HOA NAM");
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(
      ["Tên khách hàng", "Địa chỉ", "Xuất tại kho", "Lý do xuất"],
    );
    screen.getByRole("columnheader", { name: "Đơn vị tính" });
  });

  it("số lượng chia thùng và chiếc, có dòng cộng; mã đã gỡ không tính vào số thùng", () => {
    show();
    const rows = within(lineTable()).getAllByRole("row");
    expect(cells(rows[2]).slice(3)).toEqual(["Cái", "2", "5", "4", ""]);
    expect(cells(rows[3])).toEqual(["Cộng", "2", "5", "4", ""]);
  });

  it("chưa xuất thì để trống số thực xuất", () => {
    show("ACTUAL", "SCANNING");
    const rows = within(lineTable()).getAllByRole("row");
    expect(cells(rows[2])[6]).toBe("");
  });

  it("mẫu không thực xuất bỏ hẳn cột đó", () => {
    show("PLAIN");
    expect(
      screen.queryByRole("columnheader", { name: "Thực xuất" }),
    ).toBeNull();
    const rows = within(lineTable()).getAllByRole("row");
    expect(cells(rows[2]).slice(3)).toEqual(["Cái", "2", "5", ""]);
  });

  it("mẫu kèm serial gom mã theo thùng của từng sản phẩm", () => {
    show("CODES");
    const rows = within(screen.getAllByRole("table")[1]).getAllByRole("row");
    expect(rows.slice(1).map(cells)).toEqual([
      ["MB-750 - Máy bơm nước", "4"],
      ["1", "T01", "SN-1SN-2", "2"],
      ["2", "T02", "SN-3", "1"],
      ["3", "Hàng lẻ", "SN-4", "1"],
    ]);
  });
});
