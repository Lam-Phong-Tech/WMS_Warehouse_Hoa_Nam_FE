import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/api/http", () => ({
  http: { get: vi.fn(), post: vi.fn() },
}));

import { http } from "@/shared/api/http";
import { findOutboundCarton, scanOutboundCarton } from "./mvpOutboundService";

const failure = (status: number, code: string) =>
  Object.assign(new Error(code), {
    isAxiosError: true,
    response: { status, data: { error: { code, message: code } } },
  });

describe("xuất cả thùng bằng một mã", () => {
  beforeEach(() => vi.clearAllMocks());

  it("trả thông tin thùng, và null khi mã không phải mã thùng", async () => {
    vi.mocked(http.get)
      .mockResolvedValueOnce({
        carton_code: "CTN-1",
        sku_code: "SKU-1",
        sku_name: "Máy khoan",
        item_count: 6,
      })
      .mockRejectedValueOnce(failure(404, "CARTON_NOT_FOUND"))
      .mockRejectedValueOnce(failure(409, "CARTON_EMPTY"));

    await expect(findOutboundCarton("DOC-1", "ctn-1")).resolves.toEqual({
      code: "CTN-1",
      skuCode: "SKU-1",
      skuName: "Máy khoan",
      itemCount: 6,
    });
    expect(http.get).toHaveBeenCalledWith("/outbound-documents/DOC-1/cartons", {
      params: { code: "ctn-1" },
    });
    await expect(findOutboundCarton("DOC-1", "SN-1")).resolves.toBeNull();
    await expect(findOutboundCarton("DOC-1", "CTN-2")).rejects.toThrow();
  });

  it("gửi mã thùng kèm If-Match", async () => {
    vi.mocked(http.post).mockResolvedValue({ version: 5 });
    await expect(
      scanOutboundCarton({
        documentId: "DOC-1",
        code: "CTN-1",
        scanSource: "CAMERA",
        ifMatch: 4,
      }),
    ).resolves.toEqual({ version: 5 });
    expect(http.post).toHaveBeenCalledWith(
      "/outbound-documents/DOC-1/cartons",
      { code: "CTN-1", scan_source: "CAMERA" },
      { headers: { "If-Match": "4" } },
    );
  });
});
