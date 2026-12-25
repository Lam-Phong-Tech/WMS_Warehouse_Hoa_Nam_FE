import { describe, expect, it } from "vitest";
import { normalizeMisaAccounting } from "./inboundMisaNormalize";

const RAW_LINE = {
  line_id: "line-1",
  sku: "SKU-001",
  sku_name: "Màn hình",
  lot_no: "L0001",
  warehouse_id: "wh-1",
  warehouse_name: "Kho Hà Nam",
  qty: 3,
  unit: "Cái",
  price_source: "FIXED",
  price_options: { fixed: 1000, last: 900, sale: 1500 },
  unit_price: 1000,
  amount: 3000,
  debit_account: "1561",
  credit_account: "3311",
  price_error: "MISSING_PURCHASE_PRICE",
};

describe("normalizeMisaAccounting", () => {
  it("trả undefined khi thiếu payload hoặc state lạ", () => {
    expect(normalizeMisaAccounting(undefined, true)).toBeUndefined();
    expect(normalizeMisaAccounting(null, true)).toBeUndefined();
    expect(normalizeMisaAccounting({}, true)).toBeUndefined();
    expect(normalizeMisaAccounting({ state: "FOO" }, true)).toBeUndefined();
    expect(normalizeMisaAccounting({ state: "missing" }, true)).toBeUndefined();
  });

  it("map đủ 7 state và lọc available_actions lạ", () => {
    const states = [
      "MISSING",
      "READY",
      "SENT",
      "CREATED",
      "DIFF",
      "ERROR",
      "IMPORT",
    ] as const;
    for (const state of states) {
      const result = normalizeMisaAccounting(
        {
          state,
          available_actions: ["SAVE_DRAFT", "BOGUS", "RETRY_SYNC", 42],
        },
        true,
      );
      expect(result?.state).toBe(state);
      expect(result?.availableActions).toEqual(["SAVE_DRAFT", "RETRY_SYNC"]);
    }
  });

  it("priceVisible false xóa giá và tài khoản", () => {
    const raw = {
      state: "SENT",
      connection: { id: "conn-1", name: "HN - MISA" },
      header: {
        supplier_id: "sup-1",
        supplier_name: "NCC A",
        warehouse_code: "K01",
        warehouse_name: "Kho Hà Nam",
        voucher_date: "2026-12-18",
        accounting_date: "2026-12-18",
        voucher_no: "PN0001",
        description: "Nhập hàng",
        debit_account: "1561",
        credit_account: "3311",
        vat_account: "1331",
        purchase_group_label: "1 · Dùng riêng cho SXKD chịu thuế",
      },
      lines: [{ ...RAW_LINE }],
    };

    const hidden = normalizeMisaAccounting(raw, false);
    expect(hidden?.header).toMatchObject({
      supplierId: "sup-1",
      supplierName: "NCC A",
      warehouseCode: "K01",
      warehouseName: "Kho Hà Nam",
      voucherDate: "2026-12-18",
      accountingDate: "2026-12-18",
      voucherNo: "PN0001",
      description: "Nhập hàng",
    });
    expect(hidden?.header.debitAccount).toBeUndefined();
    expect(hidden?.header.creditAccount).toBeUndefined();
    expect(hidden?.header.vatAccount).toBeUndefined();
    expect(hidden?.header.purchaseGroupLabel).toBeUndefined();

    const line = hidden?.lines[0];
    expect(line).toMatchObject({
      lineId: "line-1",
      sku: "SKU-001",
      skuName: "Màn hình",
      lotNo: "L0001",
      warehouseId: "wh-1",
      warehouseName: "Kho Hà Nam",
      qty: 3,
      unit: "Cái",
    });
    expect(line?.unitPrice).toBeUndefined();
    expect(line?.amount).toBeUndefined();
    expect(line?.priceOptions).toBeUndefined();
    expect(line?.priceSource).toBeUndefined();
    expect(line?.priceError).toBeUndefined();
    expect(line?.debitAccount).toBeUndefined();
    expect(line?.creditAccount).toBeUndefined();

    const shown = normalizeMisaAccounting(raw, true);
    expect(shown?.header).toMatchObject({
      debitAccount: "1561",
      creditAccount: "3311",
      vatAccount: "1331",
      purchaseGroupLabel: "1 · Dùng riêng cho SXKD chịu thuế",
    });
    expect(shown?.lines[0]).toEqual({
      lineId: "line-1",
      sku: "SKU-001",
      skuName: "Màn hình",
      lotNo: "L0001",
      warehouseId: "wh-1",
      warehouseName: "Kho Hà Nam",
      qty: 3,
      unit: "Cái",
      priceSource: "FIXED",
      priceOptions: { fixed: 1000, last: 900, sale: 1500 },
      unitPrice: 1000,
      amount: 3000,
      debitAccount: "1561",
      creditAccount: "3311",
      priceError: "MISSING_PURCHASE_PRICE",
    });
  });

  it("bỏ dòng thiếu line_id hoặc qty không phải số", () => {
    const result = normalizeMisaAccounting(
      {
        state: "MISSING",
        lines: [
          { line_id: "ok", qty: 2 },
          { qty: 5 },
          { line_id: "bad-qty", qty: "abc" },
          { line_id: "missing-qty" },
          { line_id: 7, qty: 1 },
        ],
      },
      true,
    );
    expect(result?.lines.map((line) => line.lineId)).toEqual(["ok"]);
    expect(result?.lines[0]).toEqual({
      lineId: "ok",
      sku: "",
      skuName: "",
      qty: 2,
    });
  });

  it("map retry/events/sent_at/voucher_created_at và mặc định rỗng", () => {
    const normalized = normalizeMisaAccounting(
      {
        state: "ERROR",
        connection: { id: "conn-1", name: "HN - MISA" },
        retry: {
          attempts: 3,
          max_attempts: 3,
          last_attempt_at: "2026-12-20T01:00:00Z",
          misa_message: "Lỗi kết nối",
        },
        events: [
          {
            id: "ev-1",
            occurred_at: "2026-12-20T01:00:00Z",
            message: "Gửi lỗi",
            actor_name: "Kế toán",
          },
          { id: "ev-2", message: "Không có thời gian" },
        ],
        sent_at: "2026-12-20T00:00:00Z",
        voucher_created_at: "2026-12-20T02:00:00Z",
      },
      true,
    );
    expect(normalized?.connection).toEqual({ id: "conn-1", name: "HN - MISA" });
    expect(normalized?.retry).toEqual({
      attempts: 3,
      maxAttempts: 3,
      lastAttemptAt: "2026-12-20T01:00:00Z",
      misaMessage: "Lỗi kết nối",
    });
    expect(normalized?.events).toEqual([
      {
        id: "ev-1",
        occurredAt: "2026-12-20T01:00:00Z",
        message: "Gửi lỗi",
        actorName: "Kế toán",
      },
    ]);
    expect(normalized?.sentAt).toBe("2026-12-20T00:00:00Z");
    expect(normalized?.voucherCreatedAt).toBe("2026-12-20T02:00:00Z");

    const sparse = normalizeMisaAccounting({ state: "READY" }, true);
    expect(sparse).toEqual({
      state: "READY",
      availableActions: [],
      header: { supplierName: "", warehouseName: "" },
      lines: [],
      events: [],
    });
  });
});
