import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";

const { save, sync, settings } = vi.hoisted(() => ({
  save: vi.fn(),
  sync: vi.fn(),
  settings: { current: undefined as unknown },
}));
vi.mock("@/modules/inbound/hooks/use-inbound-misa", () => ({
  useInboundMisaSettings: () => ({ data: settings.current }),
  useSaveInboundMisaSettings: () => ({ isPending: false, mutateAsync: save }),
  useSyncInboundMisaCatalogs: () => ({ isPending: false, mutateAsync: sync }),
}));

import { InboundMisaSettingsPanel } from "./InboundMisaSettingsPanel";

const connection = {
  key: "hn",
  name: "MISA Hà Nội",
  configured: true,
  can_edit: true,
  last_synced_at: null,
  version: 3,
  enabled: false,
  start_date: "2027-01-01",
  debit_account: "1561",
  credit_account: "3311",
  vat_account: "1331",
  default_vat_rate: null,
  branch_id: "b1",
  purchase_purpose_id: "1",
  branches: [{ id: "b1", name: "Hoa Nam" }],
  stocks: [{ code: "KM", name: "Kho máy" }],
  warehouses: [
    { id: "WH-1", code: "KHO-TONG-HN", name: "Kho Hà Nội", stock_code: "KM" },
  ],
};

afterEach(() => {
  cleanupTestState();
  vi.clearAllMocks();
});

it("lưu cấu hình đúng phiên bản; kết nối chưa có mã chỉ hiện cảnh báo", async () => {
  settings.current = {
    write_enabled: false,
    purchase_purposes: [{ id: "1", name: "Nhóm 1" }],
    vat_rates: [0, 5, 8, 10],
    connections: [
      connection,
      { ...connection, key: "hcm", name: "MISA TP. HCM", configured: false },
    ],
  };
  renderWithProviders(<InboundMisaSettingsPanel />);
  expect(screen.getByText("Máy chủ đang khóa ghi sang MISA")).toBeVisible();
  expect(screen.getByText(/Chưa có mã kết nối/)).toHaveTextContent("TP. HCM");
  fireEvent.change(screen.getByLabelText(/TK Có/), {
    target: { value: "331" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledWith({
    connection: "hn",
    payload: {
      version: 3,
      enabled: false,
      start_date: "2027-01-01",
      debit_account: "1561",
      credit_account: "331",
      vat_account: "1331",
      default_vat_rate: null,
      branch_id: "b1",
      purchase_purpose_id: "1",
      warehouse_stocks: [{ warehouse_id: "WH-1", stock_code: "KM" }],
    },
  });
});
