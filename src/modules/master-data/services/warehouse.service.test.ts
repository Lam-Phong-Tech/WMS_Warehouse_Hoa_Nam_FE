import { describe, expect, it } from "vitest";
import {
  assertActiveWarehouses,
  CANONICAL_WAREHOUSE_CODE,
  orderWritableWarehouses,
} from "./warehouse.service";

const HN = {
  warehouse_id: "WH-HN",
  warehouse_code: CANONICAL_WAREHOUSE_CODE,
  warehouse_name: "Kho Hà Nội",
  status: "ACTIVE",
};
const HCM = {
  warehouse_id: "WH-HCM",
  warehouse_code: "KHO-HCM",
  warehouse_name: "Kho TP. Hồ Chí Minh",
  status: "ACTIVE",
};

describe("active warehouse guard (hai kho HN/HCM)", () => {
  it("returns every ACTIVE warehouse and drops inactive ones", () => {
    const result = assertActiveWarehouses([
      HN,
      HCM,
      { warehouse_id: "WH-OLD", warehouse_code: "KHO-CU", status: "INACTIVE" },
    ]);

    expect(result.map((row) => row.warehouse_id)).toEqual(["WH-HN", "WH-HCM"]);
  });

  it("fails closed when no warehouse is ACTIVE", () => {
    expect(() =>
      assertActiveWarehouses([
        {
          warehouse_id: "WH-OLD",
          warehouse_code: "KHO-CU",
          status: "INACTIVE",
        },
      ]),
    ).toThrowError(/received 0/);
  });
});

describe("orderWritableWarehouses", () => {
  it("keeps only writable warehouses with the default first", () => {
    const result = orderWritableWarehouses([HN, HCM], ["wh-hcm"], "WH-HCM");

    expect(result.map((row) => row.warehouse_id)).toEqual(["WH-HCM"]);
  });

  it("puts the default warehouse first when the user may write to both", () => {
    const result = orderWritableWarehouses([HN, HCM], null, "wh-hcm");

    expect(result.map((row) => row.warehouse_id)).toEqual(["WH-HCM", "WH-HN"]);
  });

  it("falls back to the Hà Nội warehouse first without a default", () => {
    const result = orderWritableWarehouses([HCM, HN], undefined, null);

    expect(result.map((row) => row.warehouse_id)).toEqual(["WH-HN", "WH-HCM"]);
  });
});
