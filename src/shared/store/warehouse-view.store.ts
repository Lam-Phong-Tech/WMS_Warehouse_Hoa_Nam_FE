import { create } from "zustand";
import { persist } from "zustand/middleware";

/** "ALL" = gộp mọi kho (chỉ người có quyền báo cáo tổng hợp); còn lại = id kho. */
export const ALL_WAREHOUSES = "ALL";

interface WarehouseViewState {
  selected: string | null;
  setSelected: (value: string) => void;
}

/**
 * Kho đang chọn ở menu đầu sidebar. Hiện mới là lựa chọn hiển thị; lọc dữ liệu
 * theo kho sẽ nối vào ở bước B4 của phương án 2 kho
 * (docs/Two_Warehouse_Permission_Plan.md, phía BE).
 */
export const useWarehouseViewStore = create<WarehouseViewState>()(
  persist(
    (set) => ({
      selected: null,
      setSelected: (value) => set({ selected: value }),
    }),
    { name: "hn-warehouse-view" },
  ),
);
