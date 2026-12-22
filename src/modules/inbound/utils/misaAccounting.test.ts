import { describe, expect, it } from "vitest";
import type {
  InboundMisaAccounting,
  InboundMisaState,
} from "@/modules/inbound/types";
import {
  createMisaDraft,
  isMisaEditable,
  misaBannerTone,
  misaAccountingPayload,
  misaFooterActions,
  misaHistoryDefaultOpen,
  misaLinesTotal,
  resolveMisaDraft,
} from "./misaAccounting";

const FULL_ACTIONS: InboundMisaAccounting["availableActions"] = [
  "SAVE_DRAFT",
  "SAVE_AND_SCAN",
  "EDIT_HEADER",
  "SAVE_AND_RESUBMIT",
  "MARK_DIFF_RESOLVED",
  "RETRY_SYNC",
  "REVERSE",
];

function accounting(
  state: InboundMisaState,
  overrides: Partial<InboundMisaAccounting> = {},
): InboundMisaAccounting {
  return {
    state,
    availableActions: FULL_ACTIONS,
    header: {
      supplierId: "sup-1",
      supplierName: "NCC A",
      warehouseName: "Kho Hà Nam",
      accountingDate: "2026-12-18",
    },
    lines: [
      {
        lineId: "l1",
        sku: "A",
        skuName: "A",
        qty: 2,
        unit: "Cái",
        priceSource: "FIXED",
        unitPrice: 1000,
      },
      {
        lineId: "l2",
        sku: "B",
        skuName: "B",
        qty: 3,
        unit: "Cái",
        unitPrice: 500,
      },
    ],
    events: [],
    ...overrides,
  };
}

describe("misaAccounting helpers", () => {
  it("misaAccountingPayload chỉ gửi phần đã sửa", () => {
    const base = accounting("MISSING");
    const draft = createMisaDraft(base);
    expect(misaAccountingPayload(base, draft, false)).toEqual({ send: false });

    const [first] = base.lines;
    draft.header.description = "Diễn giải mới";
    draft.lines[first.lineId] = { priceSource: "MANUAL", unitPrice: 777 };
    expect(misaAccountingPayload(base, draft, true)).toEqual({
      send: true,
      header: { journal_memo: "Diễn giải mới" },
      lines: [
        { line_id: first.lineId, price_source: "MANUAL", unit_price: 777 },
      ],
    });
  });

  it("isMisaEditable chỉ cho MISSING/READY/ERROR/SENT-đang-sửa", () => {
    const expected: Record<InboundMisaState, [boolean, boolean]> = {
      MISSING: [true, true],
      READY: [true, true],
      SENT: [false, true],
      CREATED: [false, false],
      DIFF: [false, false],
      ERROR: [true, true],
      IMPORT: [false, false],
      REMOVED: [false, false],
    };
    for (const [state, [whenNotEditing, whenEditing]] of Object.entries(
      expected,
    ) as Array<[InboundMisaState, [boolean, boolean]]>) {
      expect(isMisaEditable(state, false), `${state} not editing`).toBe(
        whenNotEditing,
      );
      expect(isMisaEditable(state, true), `${state} editing`).toBe(whenEditing);
    }
  });

  it("misaBannerTone và misaHistoryDefaultOpen theo 7 state", () => {
    expect(misaBannerTone("MISSING")).toBe("warning");
    expect(misaBannerTone("READY")).toBe("info");
    expect(misaBannerTone("SENT")).toBe("info");
    expect(misaBannerTone("IMPORT")).toBe("info");
    expect(misaBannerTone("CREATED")).toBe("success");
    expect(misaBannerTone("DIFF")).toBe("error");
    expect(misaBannerTone("ERROR")).toBe("error");

    for (const state of [
      "MISSING",
      "READY",
      "SENT",
      "CREATED",
      "DIFF",
      "IMPORT",
    ] as const) {
      expect(misaHistoryDefaultOpen(state), state).toBe(false);
    }
    expect(misaHistoryDefaultOpen("ERROR")).toBe(true);
  });

  it("misaLinesTotal cộng dòng có giá, đếm dòng thiếu giá và ưu tiên draft", () => {
    const base = accounting("MISSING");
    expect(misaLinesTotal(base)).toEqual({
      total: 3500,
      missingPriceCount: 0,
      allPriced: true,
    });

    const missing = accounting("MISSING", {
      lines: [
        { lineId: "l1", sku: "A", skuName: "A", qty: 2, unitPrice: 1000 },
        { lineId: "l2", sku: "B", skuName: "B", qty: 3 },
      ],
    });
    expect(misaLinesTotal(missing)).toEqual({
      total: 2000,
      missingPriceCount: 1,
      allPriced: false,
    });

    const draft = resolveMisaDraft(base, {
      lines: { l2: { unitPrice: 700 } },
    });
    expect(misaLinesTotal(base, draft)).toEqual({
      total: 4100,
      missingPriceCount: 0,
      allPriced: true,
    });

    const clearedDraft = resolveMisaDraft(base, {
      lines: { l1: { unitPrice: null }, l2: { unitPrice: 700 } },
    });
    expect(misaLinesTotal(base, clearedDraft)).toEqual({
      total: 2100,
      missingPriceCount: 1,
      allPriced: false,
    });
  });

  it("misaFooterActions đúng nút và disabled theo state/availableActions", () => {
    expect(misaFooterActions("MISSING", FULL_ACTIONS, false, true)).toEqual([
      { action: "SAVE_DRAFT", disabled: false },
      { action: "SAVE_AND_SCAN", disabled: false },
    ]);
    expect(misaFooterActions("MISSING", FULL_ACTIONS, false, false)).toEqual([
      { action: "SAVE_DRAFT", disabled: false },
      { action: "SAVE_AND_SCAN", disabled: true },
    ]);
    expect(misaFooterActions("READY", FULL_ACTIONS, false, true)).toEqual([
      { action: "SAVE_DRAFT", disabled: false },
      { action: "SAVE_AND_SCAN", disabled: false },
    ]);
    expect(misaFooterActions("SENT", FULL_ACTIONS, false, true)).toEqual([]);
    expect(misaFooterActions("SENT", FULL_ACTIONS, true, true)).toEqual([
      { action: "SAVE_AND_RESUBMIT", disabled: false },
    ]);
    expect(misaFooterActions("CREATED", FULL_ACTIONS, true, true)).toEqual([]);
    expect(misaFooterActions("DIFF", FULL_ACTIONS, false, true)).toEqual([
      { action: "MARK_DIFF_RESOLVED", disabled: false },
    ]);
    expect(misaFooterActions("ERROR", FULL_ACTIONS, false, true)).toEqual([
      { action: "RETRY_SYNC", disabled: false },
    ]);
    expect(misaFooterActions("IMPORT", FULL_ACTIONS, true, true)).toEqual([]);

    expect(misaFooterActions("MISSING", ["SAVE_DRAFT"], false, true)).toEqual([
      { action: "SAVE_DRAFT", disabled: false },
    ]);
  });

  it("createMisaDraft và resolveMisaDraft không làm bẩn dữ liệu gốc", () => {
    const base = accounting("MISSING");
    const snapshot = structuredClone(base);
    const created = createMisaDraft(base);
    expect(created).toEqual({
      header: {
        supplierId: "sup-1",
        supplierName: "NCC A",
        warehouseName: "Kho Hà Nam",
        accountingDate: "2026-12-18",
      },
      lines: {
        l1: { priceSource: "FIXED", unitPrice: 1000 },
        l2: { priceSource: "", unitPrice: 500 },
      },
    });

    const resolved = resolveMisaDraft(base, {
      header: { supplierName: "NCC B" },
      lines: { l2: { priceSource: "MANUAL", unitPrice: 700 } },
    });
    expect(resolved.header).toEqual({
      ...created.header,
      supplierName: "NCC B",
    });
    expect(resolved.lines.l2).toEqual({
      priceSource: "MANUAL",
      unitPrice: 700,
    });
    expect(resolved.lines.l1).toEqual(created.lines.l1);
    expect(base).toEqual(snapshot);
    expect(created.header.supplierName).toBe("NCC A");
    expect(created.lines.l2).toEqual({ priceSource: "", unitPrice: 500 });
  });
});
