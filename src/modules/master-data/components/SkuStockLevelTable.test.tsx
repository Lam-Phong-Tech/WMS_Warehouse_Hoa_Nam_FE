import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SkuStockLevelTable } from "./SkuStockLevelTable";
import {
  changedStockLevels,
  warehouseStockErrors,
  type StockEdits,
} from "./sku-stock-levels";

const level = {
  warehouse_id: "hn",
  warehouse_code: "HN",
  warehouse_name: "Kho Hà Nội",
  can_write: true,
  min_stock: null as number | null,
  max_stock: null as number | null,
};
const levels = [
  { ...level, min_stock: 5 },
  {
    ...level,
    warehouse_id: "hcm",
    warehouse_code: "HCM",
    warehouse_name: "Kho Hồ Chí Minh",
  },
];
const copy = (vi: string) => vi;
const row = (name: RegExp) => screen.getByRole("row", { name });

function Editor({ canWriteHcm = true }) {
  const [general, setGeneral] = useState({ min: "20", max: "200" });
  const [edits, setEdits] = useState<StockEdits>({});
  return (
    <SkuStockLevelTable
      general={general}
      levels={[levels[0], { ...levels[1], can_write: canWriteHcm }]}
      edits={edits}
      onGeneralChange={setGeneral}
      onWarehouseChange={(id, next) =>
        setEdits((current) => ({ ...current, [id]: next }))
      }
      copy={copy}
    />
  );
}

describe("SkuStockLevelTable", () => {
  it("ô trống theo mức chung và cột Đang áp dụng đổi theo khi gõ", async () => {
    const user = userEvent.setup();
    render(<Editor />);
    expect(row(/Kho Hà Nội/)).toHaveTextContent("5 – 200Tối thiểu đặt riêng");
    expect(row(/Kho Hồ Chí Minh/)).toHaveTextContent("20 – 200Theo mức chung");
    const hcmMax = screen.getByLabelText("Tồn tối đa – Kho Hồ Chí Minh");
    expect(hcmMax).toHaveAttribute("placeholder", "200");
    await user.type(hcmMax, "50");
    expect(row(/Kho Hồ Chí Minh/)).toHaveTextContent("20 – 50Tối đa đặt riêng");
    const generalMin = screen.getByLabelText("Tồn tối thiểu – Mức chung");
    await user.clear(generalMin);
    await user.type(generalMin, "8");
    expect(row(/Kho Hồ Chí Minh/)).toHaveTextContent("8 – 50");
  });

  it("kho không được ghi thì chỉ xem; không truyền onChange thì cả bảng chỉ xem", () => {
    const { rerender } = render(<Editor canWriteHcm={false} />);
    expect(screen.queryByLabelText(/Kho Hồ Chí Minh/)).toBeNull();
    expect(screen.getAllByRole("textbox")).toHaveLength(4);
    rerender(
      <SkuStockLevelTable
        general={{ min: "", max: "" }}
        levels={levels}
        copy={copy}
      />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(row(/Kho Hồ Chí Minh/)).toHaveTextContent("Chưa đặt định mức");
  });

  it("cho thử lại khi không tải được kho", async () => {
    const retry = vi.fn();
    render(
      <SkuStockLevelTable
        general={{ min: "", max: "" }}
        levels={[]}
        failed
        onRetry={retry}
        copy={copy}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("sku stock level rules", () => {
  it("chỉ gửi kho đã đổi; xoá trống gửi null", () => {
    expect(changedStockLevels(levels, {})).toEqual([]);
    expect(
      changedStockLevels(levels, {
        hn: { min: "", max: "" },
        hcm: { min: "", max: "" },
      }),
    ).toEqual([{ warehouse_id: "hn", min_stock: null, max_stock: null }]);
  });

  it("báo lỗi khi mức đang áp dụng của kho có tối đa không lớn hơn tối thiểu", () => {
    const check = (general: { min: string; max: string }, edits: StockEdits) =>
      warehouseStockErrors(general, levels, edits, "sai");
    expect(check({ min: "1", max: "9" }, {})).toEqual({});
    // Mức chung hạ tối đa xuống dưới tối thiểu riêng của kho HN.
    expect(check({ min: "1", max: "4" }, {})).toEqual({
      "stock.hn.min": "sai",
    });
    expect(
      check({ min: "", max: "" }, { hcm: { min: "9", max: "4" } }),
    ).toEqual({ "stock.hcm.max": "sai" });
  });
});
