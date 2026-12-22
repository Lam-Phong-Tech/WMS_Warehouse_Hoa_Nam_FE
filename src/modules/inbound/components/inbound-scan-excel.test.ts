import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { InboundLine, InboundScanEntry } from "../types";
import {
  checkScanRows,
  parseScanExcel,
  ScanExcelError,
  scanRowIdentity,
  type ScanExcelRow,
} from "./inbound-scan-excel";

const t = ((key: string) => key.split(".").pop()!) as unknown as TranslateFn;

function buffer(rows: unknown[][]): ArrayBuffer {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "S");
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

const HEADER = ["ma_sku", "serial", "so_lo", "so_luong", "ma_quet"];
const row = (no: number, data: Partial<ScanExcelRow>): ScanExcelRow => ({
  row: no,
  ma_sku: "KP 90A1",
  serial: "",
  so_lo: "",
  so_luong: "",
  ma_quet: "",
  rounded: false,
  ...data,
});
const lines = [
  { sku: "KP 90A1", productType: "PRODUCT", expected: 3, scanned: 1 },
  { sku: "CTAC6351", productType: "COMPONENT", expected: 20, scanned: 0 },
] as InboundLine[];
const check = (
  rows: ScanExcelRow[],
  extra: Partial<Parameters<typeof checkScanRows>[1]> = {},
) =>
  checkScanRows(
    rows,
    { lines, entries: [], taken: [], defaultLot: "l1", ...extra },
    t,
  );

describe("parseScanExcel", () => {
  it("keeps Excel row numbers, skips blank rows and reads numeric serials in full", () => {
    const rows = parseScanExcel(
      buffer([HEADER, ["KP 90A1", 30476001007], [], ["KP 90A1", "S2", "L9"]]),
      t,
    );
    expect(rows.map((item) => [item.row, item.serial, item.so_lo])).toEqual([
      [2, "30476001007", ""],
      [4, "S2", "L9"],
    ]);
  });

  it("flags numeric serials that Excel has already rounded", () => {
    const [item] = parseScanExcel(
      buffer([HEADER, ["KP 90A1", 1234567890123456]]),
      t,
    );
    expect(item.rounded).toBe(true);
    expect(check([item])[0].error).toBe("rowSerialRounded");
  });

  it("rejects files without the template header or without data", () => {
    expect(() => parseScanExcel(buffer([["a", "b"]]), t)).toThrow(
      ScanExcelError,
    );
    expect(() => parseScanExcel(buffer([HEADER]), t)).toThrow("errEmpty");
  });
});

describe("checkScanRows", () => {
  it("builds the same payload as a manual scan and uses the lot typed on screen", () => {
    const [item] = check([row(2, { serial: "s1" })]);
    expect(item).toMatchObject({
      payload: "HN1|SKU=KP 90A1|ITEM=S1",
      lotNo: "L1",
      quantity: 1,
    });
    expect(item.error).toBeUndefined();
  });

  it("rejects duplicate, unknown SKU, over-document and already known codes", () => {
    const result = check(
      [
        row(2, { serial: "S1" }),
        row(3, { serial: "s1" }),
        row(4, { serial: "S9", ma_sku: "KP 90A9" }),
        row(5, { serial: "OLD" }),
        row(6, { serial: "HERE" }),
        row(7, { serial: "S2" }),
        row(8, { serial: "S3" }),
      ],
      {
        taken: [{ code: "OLD", status: "REGISTERED", docNo: "NK00120" }],
        entries: [{ status: "ACTIVE", itemCode: "HERE" }] as InboundScanEntry[],
      },
    );
    expect(result.map((item) => item.error)).toEqual([
      undefined,
      "rowDuplicate",
      "rowSkuNotInDocument",
      "rowRegisteredAt",
      "rowInDocument",
      undefined,
      "rowOverDocument",
    ]);
  });

  it("requires a box code and quantity for components", () => {
    const component = { ma_sku: "CTAC6351" };
    const result = check([
      row(2, { ...component, so_luong: "5" }),
      row(3, { ...component, ma_quet: "BOX-CTAC6351-001" }),
      row(4, { ...component, ma_quet: "BOX-CTAC6351-001", so_luong: "20" }),
    ]);
    expect(result.map((item) => item.error)).toEqual([
      "rowComponentNeedsBox",
      "rowBoxQuantity",
      undefined,
    ]);
    expect(result[2]).toMatchObject({
      payload: "BOX-CTAC6351-001",
      quantity: 20,
    });
  });

  it("asks the server about the item code, never about box codes", () => {
    expect(scanRowIdentity(row(2, { ma_quet: "BOX-CTAC6351-001" }))).toBe("");
    expect(
      scanRowIdentity(row(2, { ma_quet: "HN1|SKU=KP 90A1|ITEM=X1" })),
    ).toBe("X1");
  });
});
