import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ApiEnvelopeError } from "@/shared/api/api-error";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";

vi.mock("@/shared/data/reference-queries", () => ({
  useWarehouseDirectory: vi.fn(() => ({
    data: [
      { id: "WH-OTHER", name: "Kho khác" },
      { id: "WH-1", name: "Kho tổng Hoa Nam" },
    ],
  })),
}));

vi.mock("@/shared/components/DocumentAttachmentsPanel", () => ({
  DocumentAttachmentsPanel: (props: {
    documentType: string;
    documentId: string;
    disabled?: boolean;
    hideWhenEmpty?: boolean;
    hideTitle?: boolean;
  }) => (
    <div
      data-testid="attachments-panel"
      data-document-type={props.documentType}
      data-document-id={props.documentId}
      data-disabled={String(props.disabled)}
      data-hide-when-empty={String(props.hideWhenEmpty)}
      data-hide-title={String(Boolean(props.hideTitle))}
    />
  ),
}));

const { misaVendors, submitMisa, saveMisa, resolveMisa } = vi.hoisted(() => ({
  submitMisa: vi.fn(),
  saveMisa: vi.fn(),
  resolveMisa: vi.fn(),
  misaVendors: {
    options: [{ value: "amis-1", label: "NCC00012 · Kubota Việt Nam" }],
    loading: false,
    error: null,
    retry: vi.fn(),
    onSearch: vi.fn(),
    select: vi.fn(async () => ({
      id: "SUP-M",
      label: "NCC00012 · Kubota Việt Nam",
      address: "Bình Dương",
    })),
  },
}));
vi.mock("@/modules/inbound/hooks/use-inbound-misa", () => ({
  useInboundMisaSummary: vi.fn(() => ({ data: undefined })),
  useInboundMisaVendorSearch: vi.fn(() => misaVendors),
  useInboundMisaAccounts: vi.fn(() => ({ data: undefined })),
  useSubmitInboundMisa: vi.fn(() => ({
    isPending: false,
    mutateAsync: submitMisa,
  })),
  useSaveInboundMisaAccounting: vi.fn(() => ({
    isPending: false,
    mutateAsync: saveMisa,
  })),
  useResolveInboundMisaDiff: vi.fn(() => ({
    isPending: false,
    mutateAsync: resolveMisa,
  })),
}));
vi.mock("@/modules/inbound/hooks/use-inbound", () => ({
  useInboundDetail: vi.fn(),
  useInboundScanEntries: vi.fn(),
  useRegisterInboundBox: vi.fn(() => ({
    isPending: false,
    mutateAsync: vi.fn(),
  })),
  // GĐ1 scan-driven: picker "Thêm dòng linh kiện" gọi ensure-component-line.
  useEnsureComponentLine: vi.fn(() => ({
    isPending: false,
    mutateAsync: vi.fn(),
  })),
  useScanInbound: vi.fn(() => ({ isPending: false, mutateAsync: vi.fn() })),
  useUnscanInbound: vi.fn(),
  usePostInboundReceipt: vi.fn(() => ({
    isPending: false,
    mutateAsync: vi.fn(),
  })),
  useCancelInbound: vi.fn(() => ({ isPending: false, mutateAsync: vi.fn() })),
  // Inbound Carton Scan v1.0 §3.3: mốc "Đã quét xong thùng" (audit-only).
  useCompleteInboundCartonScan: vi.fn(() => ({
    isPending: false,
    mutateAsync: vi.fn(),
  })),
  useCompleteInboundLineSku: vi.fn(() => ({
    isPending: false,
    mutateAsync: vi.fn(),
  })),
}));
vi.mock("@/modules/master-data/hooks/use-mvp-master", () => ({
  useMvpSkus: vi.fn(() => ({ data: { data: [SKU_ROW] }, isLoading: false })),
  useMvpProductCatalogs: vi.fn(() => ({
    data: {
      brands: [],
      categories: [],
      models: [],
      powerSources: [],
      packageVariants: [],
    },
    isLoading: false,
  })),
}));
// §4.3: mã quét không composite được classify read-only để nhận diện CARTON.
vi.mock("@/modules/scan/services/scanService", () => ({
  classifyScanCodes: vi.fn(),
}));
vi.mock("@/shared/utils/print-html", () => ({
  printElement: vi.fn(),
}));

import {
  useCancelInbound,
  useCompleteInboundCartonScan,
  useCompleteInboundLineSku,
  useInboundDetail,
  useInboundScanEntries,
  usePostInboundReceipt,
  useScanInbound,
  useUnscanInbound,
} from "@/modules/inbound/hooks/use-inbound";
import { classifyScanCodes } from "@/modules/scan/services/scanService";
import { useAuthStore } from "@/shared/store/auth.store";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { printElement } from "@/shared/utils/print-html";
import { InboundScanModal } from "./MvpInboundScreens";

const SKU_ROW = {
  sku_id: "SKU-1",
  sku_code: "DCH-DRILL-DJZ10A-220V-V1",
  sku_name: "Máy khoan DJZ10A",
  sku_type: "PRODUCT",
  is_serial_tracked: true,
  status: "ACTIVE",
};

const DETAIL = {
  document: {
    id: "IN-1",
    code: "IN-20260810-003",
    source: "Nhà cung cấp TQ",
    date: "2026-08-10",
    warehouseId: "WH-1",
    expected: 2,
    scanned: 1,
    posted: 0,
    remaining: 1,
    status: "SCANNING" as const,
    createdBy: "thukho",
    version: 4,
  },
  lines: [
    {
      id: "L-1",
      documentId: "IN-1",
      productId: "SKU-1",
      sku: "DCH-DRILL-DJZ10A-220V-V1",
      skuName: "Máy khoan DJZ10A",
      scanTarget: "-",
      expected: 2,
      scanned: 1,
      posted: 0,
      remaining: 1,
      validation: "VALID" as const,
      selected: false,
      productUnit: "Cái",
      infoComplete: true,
      missingInfo: [] as string[],
    },
  ],
};

/**
 * SKU vừa sinh ra lúc quét: BE mới chỉ đặt được mã, tên tạm bằng chính mã và
 * chưa có đơn vị tính — đúng trạng thái khoá nút Ghi nhận nhập kho.
 */
const DETAIL_MISSING_INFO = {
  ...DETAIL,
  lines: [
    {
      ...DETAIL.lines[0],
      id: "L-2",
      productId: "SKU-NEW",
      sku: "HN-NEW-0001",
      skuName: "HN-NEW-0001",
      productUnit: "",
      infoComplete: false,
      missingInfo: ["sku_name", "unit"] as string[],
    },
  ],
};

const ACTIVE_ENTRY = {
  id: "E-1",
  lineId: "L-1",
  itemId: "ITEM-1",
  itemCode: "ITEM-BC-000008",
  sku: "DCH-DRILL-DJZ10A-220V-V1",
  skuName: "Máy khoan DJZ10A",
  quantity: 1,
  scanSource: "CAMERA_OR_MANUAL_CODE",
  status: "ACTIVE" as const,
};

const REMOVED_ENTRY = {
  ...ACTIVE_ENTRY,
  id: "E-2",
  itemId: "ITEM-2",
  itemCode: "ITEM-BC-000009",
  scanSource: "MANUAL",
  status: "REMOVED" as const,
};

function grant(permissionCodes: string[]) {
  useAuthStore.setState({ isSuperAdmin: false, permissionCodes });
}

function mockHooks(
  entries: Array<typeof ACTIVE_ENTRY | typeof REMOVED_ENTRY> = [ACTIVE_ENTRY],
  unscanMutateAsync = vi.fn(),
  completeCartonMutateAsync = vi.fn(),
) {
  vi.mocked(useCompleteInboundCartonScan).mockReturnValue({
    isPending: false,
    mutateAsync: completeCartonMutateAsync,
  } as never);
  vi.mocked(useInboundDetail).mockReturnValue({
    data: DETAIL,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as never);
  vi.mocked(useInboundScanEntries).mockReturnValue({
    data: entries,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as never);
  vi.mocked(useUnscanInbound).mockReturnValue({
    isPending: false,
    mutateAsync: unscanMutateAsync,
  } as never);
  vi.mocked(useScanInbound).mockReturnValue({
    isPending: false,
    mutateAsync: vi.fn(),
  } as never);
  vi.mocked(usePostInboundReceipt).mockReturnValue({
    isPending: false,
    mutateAsync: vi.fn(),
  } as never);
  vi.mocked(useCancelInbound).mockReturnValue({
    isPending: false,
    mutateAsync: vi.fn(),
  } as never);
  return unscanMutateAsync;
}

/**
 * Annex D SCR-IN-01 + ERD bảng 28. Trước đây IN-03 chỉ có `scanLog` trong state
 * phiên nên bằng chứng quét mất sau reload, và không có đường gỡ mã quét sai.
 */
describe("IN-03 · bảng mã đã quét và gỡ mã trước Post", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("hiển thị thời điểm tạo thực tế theo giờ Việt Nam thay vì ngày chứng từ", async () => {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: {
          ...DETAIL.document,
          date: "2026-11-05T17:00:00.000000Z",
          createdAt: "2026-11-06T04:51:15.000000Z",
        },
      },
      isLoading: false,
      isError: false,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    const field = (await screen.findByText("Ngày tạo:")).parentElement;
    expect(field).toHaveTextContent("06/11/2026 11:51");
    expect(field).not.toHaveTextContent("00:00");
  });

  it("thay nhãn cập nhật bằng lịch sử thao tác có người và giờ thực tế", async () => {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        operationHistory: [
          {
            id: "edit-1",
            action: "EDIT",
            actorName: "Người chỉnh phiếu",
            occurredAt: "2026-11-12T08:00:00Z",
            note: "Đổi ghi chú",
          },
        ],
        document: {
          ...DETAIL.document,
          updatedAt: "2026-11-12T08:00:00.000000Z",
        },
      },
      isLoading: false,
      isError: false,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(screen.queryByText("Ngày giờ cập nhật")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Lịch sử (1)" }));
    expect(await screen.findByText("Người chỉnh phiếu")).toBeInTheDocument();
    expect(screen.getByText("12/11/2026 15:00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Quét hàng" }));
    expect(
      await screen.findByRole("columnheader", { name: "ĐVT" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Cái")).toBeInTheDocument();
  });

  it("hiển thị tất cả người quét và người ghi nhận nhập kho", async () => {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        operationHistory: [
          {
            id: "scan-a",
            action: "SCAN",
            actorName: "An quét",
            occurredAt: "2026-11-15T09:18:00Z",
            note: "",
          },
          {
            id: "scan-b",
            action: "SCAN",
            actorName: "Bình quét",
            occurredAt: "2026-11-15T09:19:00Z",
            note: "",
          },
          {
            id: "post",
            action: "POST",
            actorName: "Người ghi nhận",
            occurredAt: "2026-11-15T09:20:00Z",
            note: "",
          },
        ],
        document: {
          ...DETAIL.document,
          status: "POSTED",
          scannedByNames: ["An quét", "Bình quét"],
          postedBy: "Người ghi nhận",
        },
      },
      isLoading: false,
      isError: false,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "Lịch sử (3)" }));
    // Lượt quét liền nhau gộp một mục, vẫn nêu đủ từng người; bảng ghi ai quét lượt nào.
    expect(await screen.findByText("An quét, Bình quét")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xem từng lượt quét" }));
    expect(screen.getByRole("cell", { name: "An quét" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Bình quét" })).toBeInTheDocument();
    expect(screen.getByText("Người ghi nhận")).toBeInTheDocument();
    expect(screen.queryByText("Người hủy")).not.toBeInTheDocument();
  });

  it.each([undefined, "", "Người hủy phiếu"])(
    "chỉ hiển thị mục người hủy khi có tên (%s)",
    async (cancelledBy) => {
      mockHooks();
      vi.mocked(useInboundDetail).mockReturnValue({
        data: {
          ...DETAIL,
          document: { ...DETAIL.document, status: "CANCELLED", cancelledBy },
        },
        isLoading: false,
        isError: false,
      } as never);

      renderWithProviders(
        <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
      );
      await screen.findByText("Thông tin hủy phiếu");
      if (cancelledBy) {
        expect(screen.getByText("Người hủy").parentElement).toHaveTextContent(
          cancelledBy,
        );
      } else {
        expect(screen.queryByText("Người hủy")).not.toBeInTheDocument();
      }
    },
  );

  it.each([undefined, ""])(
    "không dựng giờ 00:00 từ ngày chứng từ khi thiếu thời điểm tạo (%s)",
    async (createdAt) => {
      mockHooks();
      vi.mocked(useInboundDetail).mockReturnValue({
        data: { ...DETAIL, document: { ...DETAIL.document, createdAt } },
        isLoading: false,
        isError: false,
      } as never);

      renderWithProviders(
        <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
      );

      const field = (await screen.findByText("Ngày tạo:")).parentElement;
      expect(field).toHaveTextContent("Chưa có");
      expect(field).not.toHaveTextContent("00:00");
    },
  );

  it("hiển thị bảng mã đã quét đọc từ server, kèm SKU và nguồn quét", async () => {
    mockHooks([ACTIVE_ENTRY, REMOVED_ENTRY]);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(await screen.findByText("Mã đã quét của phiếu")).toBeInTheDocument();
    expect(
      screen.getByRole("dialog").closest(".MuiDrawer-root"),
    ).not.toBeNull();
    expect(screen.getByText("ITEM-BC-000008")).toBeInTheDocument();
    expect(screen.getByText("ITEM-BC-000009")).toBeInTheDocument();
    expect(screen.getByText("Camera / mã")).toBeInTheDocument();
    expect(screen.getByText("Nhập tay")).toBeInTheDocument();
    // Đọc từ inbound_scan_entries nên phân biệt được dòng còn hiệu lực / đã gỡ.
    expect(screen.getByText("Hợp lệ")).toBeInTheDocument();
    expect(screen.getByText("Đã gỡ")).toBeInTheDocument();
  });

  it.each(["SCANNING", "POSTED"] as const)(
    "hiển thị tên kho của phiếu %s theo đúng mã kho",
    async (status) => {
      mockHooks();
      vi.mocked(useInboundDetail).mockReturnValue({
        data: { ...DETAIL, document: { ...DETAIL.document, status } },
        isLoading: false,
        isError: false,
      } as never);

      renderWithProviders(
        <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
      );

      expect(await screen.findByText("Kho tổng Hoa Nam")).toBeInTheDocument();
      expect(screen.queryByText("Kho khác")).not.toBeInTheDocument();
    },
  );

  it("đếm số mã đã gỡ ở mức phiếu chứ không theo phiên thao tác", async () => {
    mockHooks([ACTIVE_ENTRY, REMOVED_ENTRY]);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(await screen.findByText("Mã đã quét của phiếu")).toBeInTheDocument();
    // Chuỗi tóm tắt được React render thành nhiều text node nên so trên document.
    expect(document.body.textContent).not.toContain("1 hợp lệ · 1 đã gỡ");
    expect(screen.getByText("Đã gỡ")).toBeInTheDocument();
  });

  it("gỡ mã đã quét gửi đúng entry id và version hiện tại", async () => {
    const unscan = mockHooks(
      [ACTIVE_ENTRY],
      vi.fn().mockResolvedValue({
        documentId: "IN-1",
        lineId: "L-1",
        entryId: "E-1",
        status: "REMOVED",
        requiredQuantity: 2,
        scannedQuantity: 0,
        version: 5,
      }),
    );

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Gỡ mã/ }));

    // Gỡ mã là thao tác phá huỷ — phải qua hộp thoại xác nhận trước khi gọi
    // server; nút xác nhận trong dialog cũng mang nhãn "Gỡ mã".
    expect(await screen.findByText("Gỡ mã đã quét?")).toBeInTheDocument();
    const unscanButtons = screen.getAllByRole("button", { name: /Gỡ mã/ });
    fireEvent.click(unscanButtons[unscanButtons.length - 1]);

    await waitFor(() => {
      expect(unscan).toHaveBeenCalledWith({
        id: "IN-1",
        entryId: "E-1",
        ifMatch: 4,
      });
    });
  });

  it("ẩn nút gỡ mã khi người dùng không có inbound.scan", async () => {
    grant([P.INBOUND_VIEW]);
    mockHooks([ACTIVE_ENTRY]);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(await screen.findByText("ITEM-BC-000008")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Gỡ mã/ })).toBeNull();
  });

  it("không cho gỡ mã khi phiếu đã POSTED", async () => {
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: { ...DETAIL.document, status: "POSTED" as const },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useInboundScanEntries).mockReturnValue({
      data: [ACTIVE_ENTRY],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useUnscanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(usePostInboundReceipt).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useCancelInbound).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(await screen.findByText("ITEM-BC-000008")).toBeInTheDocument();
    // BR-REV-01: sau Post phải đi Reversal, không được gỡ mã.
    expect(screen.queryByRole("button", { name: /Gỡ mã/ })).toBeNull();
    // Phiếu đã nhập kho chỉ còn hành động xem/in ở chân (In phiếu) — không còn
    // các nút sửa/hủy/ghi nhận của phiếu đang quét.
    const footer = screen
      .getByRole("dialog")
      .querySelector(".hn-inbound-scan-footer");
    expect(footer).not.toBeNull();
    expect(
      within(footer as HTMLElement).getByRole("button", { name: "In phiếu" }),
    ).toBeInTheDocument();
    for (const name of ["Sửa thông tin", "Hủy phiếu", "Ghi nhận nhập"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.getByRole("button", { name: "Đóng" })).toBeInTheDocument();
  });
});

/**
 * Inbound Carton Scan v1.0 (Implementation Delta 20/08/2026) — carton scan
 * context: scan CARTON đặt "Thùng đang quét", Item quét khi thùng active mang
 * container_id, nút "Đã quét xong thùng" chỉ audit + đóng context (CTN-01/02),
 * chuyển thùng khi đang dở bị chặn (CTN-T07).
 */
describe("IN-03 · carton scan context (Đã quét xong thùng)", () => {
  const CARTON_UUID = "11111111-1111-4111-8111-111111111111";
  const CARTON_CLASSIFY = {
    classification: "CONTAINER",
    container_id: CARTON_UUID,
    container_code: "CTN-001",
    container_type: "CARTON",
    sku_id: "SKU-1",
    stock_effect: "NONE",
  };
  const CARTON_ENTRY = {
    ...ACTIVE_ENTRY,
    id: "E-CTN-1",
    itemId: "ITEM-CTN-1",
    itemCode: "ITEM-BC-000010",
    containerId: CARTON_UUID,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  async function scanCode(code: string) {
    const input = await screen.findByLabelText("Quét mã");
    fireEvent.change(input, { target: { value: code } });
    fireEvent.keyDown(input, { key: "Enter" });
  }

  it("quét mã CARTON đặt thùng đang quét, không gọi endpoint scan", async () => {
    const scanMutate = vi.fn();
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);
    vi.mocked(classifyScanCodes).mockResolvedValue(CARTON_CLASSIFY as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("CTN-001");

    expect(
      await screen.findByText("Thùng đang quét: CTN-001"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Đã quét xong thùng/ }),
    ).toBeInTheDocument();
    // Kích hoạt thùng là stock-neutral thuần UI — không có scan API call.
    expect(scanMutate).not.toHaveBeenCalled();
    expect(classifyScanCodes).toHaveBeenCalledWith({
      raw_code: "CTN-001",
      context: "INBOUND",
      warehouse_id: "WH-1",
    });
  });

  it("Item quét khi thùng active mang container_id của thùng (CTN-05)", async () => {
    const scanMutate = vi
      .fn()
      .mockResolvedValue([
        { code_value: "SN-0002", status: "VALID", version: 5 },
      ]);
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);
    vi.mocked(classifyScanCodes)
      .mockResolvedValueOnce(CARTON_CLASSIFY as never)
      .mockResolvedValueOnce({ classification: "ITEM" } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("CTN-001");
    await screen.findByText("Thùng đang quét: CTN-001");
    await scanCode("SN-0002");

    await waitFor(() => {
      expect(scanMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "IN-1",
          code: "SN-0002",
          containerId: CARTON_UUID,
        }),
      );
    });
  });

  it("bấm Đã quét xong thùng gọi audit endpoint rồi đóng context", async () => {
    const completeMutate = vi.fn().mockResolvedValue({
      documentId: "IN-1",
      containerId: CARTON_UUID,
      cartonCode: "CTN-001",
      actualItemQty: 1,
    });
    mockHooks([CARTON_ENTRY], vi.fn(), completeMutate);
    vi.mocked(classifyScanCodes).mockResolvedValue(CARTON_CLASSIFY as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("CTN-001");
    // Count đọc từ inbound_scan_entries theo containerId (sống qua reload).
    expect(
      await screen.findByText("Thùng đang quét: CTN-001"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Đã quét xong thùng/ }));

    await waitFor(() => {
      expect(completeMutate).toHaveBeenCalledWith({
        id: "IN-1",
        containerId: CARTON_UUID,
      });
    });
    // CTN-01: đóng active carton context sau khi xác nhận.
    await waitFor(() => {
      expect(screen.queryByText("Thùng đang quét: CTN-001")).toBeNull();
    });
  });

  it("ô Mã thùng mở thùng theo tem NCC, máy quét sau mang carton_code", async () => {
    const scanMutate = vi
      .fn()
      .mockResolvedValue([
        { code_value: "SN-0002", status: "VALID", version: 5 },
      ]);
    const completeMutate = vi.fn().mockResolvedValue({
      documentId: "IN-1",
      containerId: CARTON_UUID,
      cartonCode: "CTN-NEW",
      actualItemQty: 1,
    });
    mockHooks(
      [{ ...CARTON_ENTRY, containerCode: "CTN-NEW" } as never],
      vi.fn(),
      completeMutate,
    );
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);
    // Quét lại đúng tem thùng ở ô chính không bị coi là thùng khác.
    vi.mocked(classifyScanCodes)
      .mockResolvedValueOnce({ classification: "ITEM" } as never)
      .mockResolvedValueOnce({
        ...CARTON_CLASSIFY,
        container_code: "CTN-NEW",
      } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    const field = await screen.findByLabelText("Mã thùng (tùy chọn)");
    fireEvent.change(field, { target: { value: "ctn-new" } });
    fireEvent.blur(field);
    await screen.findByText("Thùng đang quét: CTN-NEW");
    await scanCode("SN-0002");
    await waitFor(() =>
      expect(scanMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "SN-0002",
          cartonCode: "CTN-NEW",
          containerId: undefined,
        }),
      ),
    );
    await scanCode("CTN-NEW");
    await waitFor(() => expect(classifyScanCodes).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/trước khi chuyển sang/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Đã quét xong thùng/ }));
    await waitFor(() =>
      expect(completeMutate).toHaveBeenCalledWith({
        id: "IN-1",
        containerId: CARTON_UUID,
      }),
    );
  });

  it("chặn chuyển thùng khi thùng hiện tại chưa bấm xong (CTN-T07)", async () => {
    mockHooks([]);
    vi.mocked(classifyScanCodes)
      .mockResolvedValueOnce(CARTON_CLASSIFY as never)
      .mockResolvedValueOnce({
        ...CARTON_CLASSIFY,
        container_id: "22222222-2222-4222-8222-222222222222",
        container_code: "CTN-002",
      } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("CTN-001");
    await screen.findByText("Thùng đang quét: CTN-001");
    await scanCode("CTN-002");

    // Vẫn là CTN-001; diễn biến scan ghi rõ yêu cầu bấm xong thùng trước.
    expect(
      await screen.findAllByText(
        /Hãy bấm "Đã quét xong thùng" trước khi chuyển sang CTN-002/,
      ),
    ).not.toHaveLength(0);
    expect(screen.getByText("Thùng đang quét: CTN-001")).toBeInTheDocument();
    expect(screen.queryByText("Thùng đang quét: CTN-002")).toBeNull();
  });
});

/**
 * Luồng scan-driven cho LINH KIỆN theo mã HỘP (BOX-<SKU>-<seq>): quét một mã
 * hộp mở ô nhập số lượng đếm tay + nút Xác nhận; xác nhận mới gửi lên server
 * (code_value = mã hộp, không kèm line_id/container_id — server tự lo). Không
 * cần chọn SKU / thêm dòng / đăng ký hộp thủ công trước.
 */
describe("IN-03 · quét mã hộp linh kiện (scan-driven)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  async function scanCode(code: string) {
    const input = await screen.findByLabelText("Quét mã");
    fireEvent.change(input, { target: { value: code } });
    fireEvent.keyDown(input, { key: "Enter" });
  }

  it("quét mã hộp mở ô nhập số lượng, chưa gọi endpoint scan", async () => {
    const scanMutate = vi.fn();
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("BOX-HN-COMP-BASE-003-0001");

    // Nhận diện là hộp linh kiện, hiện panel số lượng — chưa ghi nhận.
    expect(
      await screen.findByText("Hộp linh kiện: HN-COMP-BASE-003"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Xác nhận/ }),
    ).toBeInTheDocument();
    // Không gọi classify (đã nhận diện tại client) và chưa gọi scan.
    expect(classifyScanCodes).not.toHaveBeenCalled();
    expect(scanMutate).not.toHaveBeenCalled();
  });

  it("khôi phục tiêu điểm số lượng hộp khi quay lại tab quét", async () => {
    mockHooks([]);
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("BOX-HN-COMP-BASE-003-0001");
    const quantity = await screen.findByLabelText(
      /^Số lượng linh kiện trong hộp/,
    );
    const overview = screen.getByRole("tab", { name: "Tổng quan" });
    overview.focus();
    fireEvent.click(overview);
    const scan = screen.getByRole("tab", { name: "Quét hàng" });
    scan.focus();
    fireEvent.click(scan);
    await waitFor(() => expect(quantity).toHaveFocus());
  });

  it("xác nhận số lượng gửi mã hộp lên scan (không kèm line/container)", async () => {
    const scanMutate = vi.fn().mockResolvedValue([
      {
        code_value: "BOX-HN-COMP-BASE-003-0001",
        status: "VALID",
        version: 5,
      },
    ]);
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("BOX-HN-COMP-BASE-003-0001");
    await screen.findByText("Hộp linh kiện: HN-COMP-BASE-003");

    // Ô số lượng là UiNumberField (type="text" + inputMode numeric), không
    // còn là spinbutton của <input type="number">.
    fireEvent.change(
      await screen.findByRole("textbox", {
        name: /Số lượng linh kiện trong hộp/,
      }),
      { target: { value: "5" } },
    );
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận/ }));

    await waitFor(() => {
      expect(scanMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "IN-1",
          code: "BOX-HN-COMP-BASE-003-0001",
          quantity: 5,
          includeCodeValue: true,
          ifMatch: 4,
        }),
      );
    });
    // Mã hộp tự mang SKU: server tự tạo dòng + đăng ký hộp, FE không gửi kèm.
    const arg = scanMutate.mock.calls[0][0];
    expect(arg.lineId).toBeUndefined();
    expect(arg.containerId).toBeUndefined();
  });
});

/**
 * SKU mới (mã item) lần đầu: backend trả NEW_SKU_TYPE_REQUIRED → FE hiện hộp
 * thoại chọn Sản phẩm / Linh kiện → gửi lại lần quét kèm new_sku_type.
 */
describe("IN-03 · hỏi loại SKU mới khi quét lần đầu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  async function scanCode(code: string) {
    const input = await screen.findByLabelText("Quét mã");
    fireEvent.change(input, { target: { value: code } });
    fireEvent.keyDown(input, { key: "Enter" });
  }

  function newSkuTypeRequiredError() {
    return {
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          error: {
            code: "NEW_SKU_TYPE_REQUIRED",
            message: "SKU chưa có trong hệ thống — hãy chọn loại.",
          },
        },
      },
    };
  }

  it("mã đã quét trùng báo đúng mã, không báo lỗi trạng thái phiếu", async () => {
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiEnvelopeError({
          status: "error",
          error_code: "DUPLICATE_ITEM_IN_DOCUMENT",
          message: "Một item chỉ được scan một lần trong cùng phiếu nhập.",
        }),
      ),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("HN1|SKU=DUP-1|ITEM=SN-DUP");

    expect(
      await screen.findByText(
        "Mã này đã được quét trong phiếu nhập này. Mỗi mã chỉ ghi nhận một lần — hãy kiểm tra lại tem/mã.",
        { selector: ".hn-scan-log-result" },
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Trạng thái phiếu không cho phép thao tác này/),
    ).not.toBeInTheDocument();
  });

  it("hỏi loại rồi gửi lại kèm new_sku_type khi chọn Linh kiện", async () => {
    const scanMutate = vi
      .fn()
      .mockRejectedValueOnce(newSkuTypeRequiredError())
      .mockResolvedValueOnce([
        {
          code_value: "HN1|SKU=NEW-SKU-9|ITEM=SN-1",
          status: "VALID",
          version: 5,
        },
      ]);
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("HN1|SKU=NEW-SKU-9|ITEM=SN-1");

    // Composite QR → không classify; hiện hộp thoại hỏi loại kèm mã SKU.
    expect(
      await screen.findByText(/chưa có trong hệ thống/),
    ).toBeInTheDocument();
    expect(screen.getByText(/NEW-SKU-9/)).toBeInTheDocument();
    expect(classifyScanCodes).not.toHaveBeenCalled();
    expect(scanMutate).toHaveBeenCalledTimes(1);
    expect(scanMutate.mock.calls[0][0].newSkuType).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: /Linh kiện/ }));

    await waitFor(() => {
      expect(scanMutate).toHaveBeenCalledTimes(2);
    });
    expect(scanMutate.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        id: "IN-1",
        code: "HN1|SKU=NEW-SKU-9|ITEM=SN-1",
        newSkuType: "COMPONENT",
      }),
    );
  });

  it("gửi new_sku_type=PRODUCT khi chọn Sản phẩm", async () => {
    const scanMutate = vi
      .fn()
      .mockRejectedValueOnce(newSkuTypeRequiredError())
      .mockResolvedValueOnce([
        {
          code_value: "HN1|SKU=NEW-SKU-9|ITEM=SN-1",
          status: "VALID",
          version: 5,
        },
      ]);
    mockHooks([]);
    vi.mocked(useScanInbound).mockReturnValue({
      isPending: false,
      mutateAsync: scanMutate,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await scanCode("HN1|SKU=NEW-SKU-9|ITEM=SN-1");
    await screen.findByText(/chưa có trong hệ thống/);

    fireEvent.click(screen.getByRole("button", { name: /Sản phẩm/ }));

    await waitFor(() => {
      expect(scanMutate).toHaveBeenCalledTimes(2);
    });
    expect(scanMutate.mock.calls[1][0].newSkuType).toBe("PRODUCT");
  });
});

/**
 * SKU mới sinh ra lúc quét chỉ có mã. Cho Ghi nhận nhập kho ở trạng thái đó là
 * đưa hàng vào kho dưới một dòng không ai đọc được, và sau khi có movement thì
 * BE khoá luôn mã/tracking (SKU_IDENTITY_IMMUTABLE_AFTER_STOCK) — nên phải chặn
 * TRƯỚC lúc Post. BE chặn cứng cùng luật ở post-receipt; các ca dưới đây khoá
 * phần FE báo sớm.
 */
describe("IN-03 · chặn Ghi nhận khi SKU mới chưa đủ thông tin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("khoá nút Ghi nhận và nêu rõ còn bao nhiêu SKU thiếu thông tin", async () => {
    mockHooks([ACTIVE_ENTRY]);
    vi.mocked(useInboundDetail).mockReturnValue({
      data: DETAIL_MISSING_INFO,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(
      await screen.findByText("Còn 1 SKU mới chưa đủ thông tin"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ghi nhận nhập" }),
    ).toBeDisabled();
    expect(screen.getByText("Thiếu thông tin")).toBeInTheDocument();
  });

  it("mở lại nút Ghi nhận khi mọi dòng đã đủ thông tin", async () => {
    mockHooks([ACTIVE_ENTRY]);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(
      await screen.findByRole("button", { name: "Ghi nhận nhập" }),
    ).toBeEnabled();
    // Banner cảnh báo chỉ xuất hiện khi thật sự còn dòng thiếu thông tin.
    expect(screen.queryByText(/chưa đủ thông tin/)).not.toBeInTheDocument();
  });

  it("gửi tên và đơn vị tính của SKU mới lên đúng dòng phiếu", async () => {
    const completeMutate = vi.fn().mockResolvedValue({
      documentId: "IN-1",
      lineId: "L-2",
      skuId: "SKU-NEW",
      skuCode: "HN-NEW-0001",
      skuName: "Máy khoan mới",
      unit: "Cái",
      infoComplete: true,
      missingInfo: [],
    });
    mockHooks([ACTIVE_ENTRY]);
    vi.mocked(useInboundDetail).mockReturnValue({
      data: DETAIL_MISSING_INFO,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useCompleteInboundLineSku).mockReturnValue({
      isPending: false,
      mutateAsync: completeMutate,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Bổ sung thông tin" }),
    );

    fireEvent.change(await screen.findByLabelText(/Tên SKU/), {
      target: { value: "Máy khoan mới" },
    });
    fireEvent.change(screen.getByLabelText(/Đơn vị tính/), {
      target: { value: "Cái" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));

    await waitFor(() => {
      expect(completeMutate).toHaveBeenCalledTimes(1);
    });
    expect(completeMutate.mock.calls[0][0]).toEqual({
      id: "IN-1",
      lineId: "L-2",
      payload: { skuName: "Máy khoan mới", unit: "Cái" },
    });
  });

  it("không cho lưu khi tên SKU vẫn trùng mã SKU", async () => {
    const completeMutate = vi.fn();
    mockHooks([ACTIVE_ENTRY]);
    vi.mocked(useInboundDetail).mockReturnValue({
      data: DETAIL_MISSING_INFO,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useCompleteInboundLineSku).mockReturnValue({
      isPending: false,
      mutateAsync: completeMutate,
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Bổ sung thông tin" }),
    );
    fireEvent.change(await screen.findByLabelText(/Tên SKU/), {
      target: { value: "hn-new-0001" },
    });
    fireEvent.change(screen.getByLabelText(/Đơn vị tính/), {
      target: { value: "Cái" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));

    expect(
      await screen.findByText("Tên SKU phải khác mã SKU."),
    ).toBeInTheDocument();
    expect(completeMutate).not.toHaveBeenCalled();
  });
});

describe("IN-03 · thông tin phiếu trong drawer quét", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("hiển thị nhà cung cấp theo mã và tên", async () => {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        supplier: { id: "SUP-3", code: "NCC-003", name: "Kubota Việt Nam" },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(await screen.findByText("Nhà cung cấp")).toBeInTheDocument();
    expect(screen.getByText("NCC-003")).toBeInTheDocument();
    expect(screen.getByText("Kubota Việt Nam")).toBeInTheDocument();
  });

  it("hiển thị Chưa có khi phiếu chưa gắn nhà cung cấp", async () => {
    mockHooks();

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    const label = await screen.findByText("Nhà cung cấp");
    expect(label.parentElement).toHaveTextContent("Chưa có");
  });

  it("gắn khối chứng từ đính kèm ở chế độ chỉ xem và ẩn khi rỗng", async () => {
    mockHooks();

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    const panel = await screen.findByTestId("attachments-panel");
    expect(panel).toHaveAttribute("data-document-type", "INBOUND");
    expect(panel).toHaveAttribute("data-document-id", "IN-1");
    expect(panel).toHaveAttribute("data-disabled", "true");
    expect(panel).toHaveAttribute("data-hide-when-empty", "true");
  });

  it.each([
    ["DRAFT", "Quét & hoàn tất nhập kho · IN-20260810-003"],
    ["SCANNING", "Quét & hoàn tất nhập kho · IN-20260810-003"],
    ["POSTED", "Chi tiết phiếu nhập kho · IN-20260810-003"],
    ["CANCELLED", "Chi tiết phiếu nhập kho · IN-20260810-003"],
  ] as const)(
    "đổi tiêu đề drawer theo trạng thái %s",
    async (status, title) => {
      mockHooks();
      vi.mocked(useInboundDetail).mockReturnValue({
        data: { ...DETAIL, document: { ...DETAIL.document, status } },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      renderWithProviders(
        <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
      );

      expect(await screen.findByText(title)).toBeInTheDocument();
    },
  );
});

/**
 * Phiếu lập danh sách trước (line_mode PLANNED) — mockup luong_nhap_kho_misa.html:
 * bảng hàng có SL chứng từ / Đã quét / Còn thiếu; ghi nhận khi còn thiếu phải nêu lý do.
 */
describe("IN-03 · đối chiếu chứng từ và nhận thiếu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  function mockPlanned(postMutate = vi.fn()) {
    mockHooks([ACTIVE_ENTRY]);
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: { ...DETAIL.document, lineMode: "PLANNED" },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn().mockResolvedValue({}),
    } as never);
    vi.mocked(usePostInboundReceipt).mockReturnValue({
      isPending: false,
      mutateAsync: postMutate,
    } as never);
    return postMutate;
  }

  it("hiện số chứng từ và số còn thiếu theo dòng", async () => {
    mockPlanned();
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    expect(await screen.findAllByText("SL chứng từ")).not.toHaveLength(0);
    expect(screen.getAllByText(/^Còn thiếu \d+$/).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/^Còn thiếu \d+ \/ \d+ so với chứng từ$/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Nhập từ Excel/ }),
    ).toBeInTheDocument();
  });

  it("bắt nhập lý do rồi mới ghi nhận theo số thực nhận", async () => {
    const postMutate = mockPlanned(
      vi.fn().mockResolvedValue({
        documentId: "IN-1",
        replayed: false,
        movements: [],
      }),
    );
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Ghi nhận nhập" }),
    );
    expect(
      await screen.findByText("Chưa quét đủ theo chứng từ"),
    ).toBeInTheDocument();
    expect(postMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Ghi nhận thiếu" }));
    expect(
      await screen.findByText("Nhập lý do nhận thiếu để ghi nhận."),
    ).toBeInTheDocument();
    expect(postMutate).not.toHaveBeenCalled();

    fireEvent.change(await screen.findByLabelText(/Lý do nhận thiếu/), {
      target: { value: "NCC giao thiếu 1 chiếc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ghi nhận thiếu" }));
    await waitFor(() =>
      expect(postMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          documentId: "IN-1",
          shortageReason: "NCC giao thiếu 1 chiếc",
        }),
      ),
    );
  });

  it("phiếu quét kiểu cũ không hỏi lý do nhận thiếu", async () => {
    const postMutate = vi.fn().mockResolvedValue({
      documentId: "IN-1",
      replayed: false,
      movements: [],
    });
    mockHooks([ACTIVE_ENTRY]);
    vi.mocked(usePostInboundReceipt).mockReturnValue({
      isPending: false,
      mutateAsync: postMutate,
    } as never);
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Ghi nhận nhập" }),
    );
    await waitFor(() => expect(postMutate).toHaveBeenCalledOnce());
    expect(screen.queryByText("Chưa quét đủ theo chứng từ")).toBeNull();
    expect(postMutate.mock.calls[0][0]).not.toHaveProperty("shortageReason");
  });
});

/**
 * Quyết định 20/12: kế toán/quản lý có quyền giá thấy tab "Tổng quan (MISA)",
 * bỏ thẻ "Thông tin phiếu" và gộp thông tin thật vào thẻ cuối; nhân viên kho giữ
 * nguyên tab "Tổng quan" + "Thông tin phiếu". Chưa có dữ liệu MISA từ BE nên
 * không dựng khối/trạng thái MISA giả.
 */
describe("IN-03 · Tổng quan (MISA) theo quyền giá", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("kế toán thấy tab Tổng quan (MISA), form chỉ xem và không còn Thông tin phiếu", async () => {
    mockHooks([ACTIVE_ENTRY]);
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: {
          ...DETAIL.document,
          status: "POSTED",
          priceVisible: true,
          sourceReference: "HD-164",
        },
        lines: [
          {
            ...DETAIL.lines[0],
            expected: 180,
            qtyDocument: 180,
            scanned: 180,
            posted: 180,
            productUnit: "Chiếc",
          },
          {
            ...DETAIL.lines[0],
            id: "L-2",
            productId: "SKU-2",
            sku: "SKU-2",
            skuName: "Máy khoan thứ hai",
            qtyDocument: 222,
            expected: 222,
            scanned: 222,
            posted: 222,
            productUnit: "Chiếc",
          },
        ],
        operationHistory: [
          {
            id: "post-1",
            action: "POST",
            actorName: "Nguyễn Văn Kho",
            occurredAt: "2026-12-18T03:42:00Z",
            note: "",
          },
          {
            id: "scan-1",
            action: "SCAN",
            actorName: "An quét",
            occurredAt: "2026-12-18T04:00:00Z",
            note: "",
          },
        ],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(
      await screen.findByRole("tab", { name: "Tổng quan (MISA)" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Tổng quan" })).toBeNull();
    const overview = screen.getByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    expect(within(overview).queryByText("Thông tin phiếu")).toBeNull();
    expect(
      within(overview).getByText("Ghi nhận lúc:").parentElement,
    ).toHaveTextContent("18/12/2026 10:42 · Nguyễn Văn Kho");
    expect(
      within(overview).getByText("Kho nhận").parentElement,
    ).toHaveTextContent("Kho tổng Hoa Nam");
    expect(
      within(overview).getByText("Mã chứng từ bên ngoài").parentElement,
    ).toHaveTextContent("HD-164");
    const goods = within(overview).getByRole("region", { name: "Hàng tiền" });
    expect(goods).toHaveTextContent("402");
    expect(within(goods).getByText("Máy khoan thứ hai")).toBeInTheDocument();
    // Phiếu không gửi MISA vẫn có mục nhật ký, báo là chưa có.
    expect(
      within(overview).getByText("Chưa có nhật ký đồng bộ MISA."),
    ).toBeInTheDocument();
    const panel = within(overview).getByTestId("attachments-panel");
    expect(panel).toHaveAttribute("data-disabled", "true");
    expect(panel).not.toHaveAttribute("data-hide-when-empty", "true");
    expect(panel).toHaveAttribute("data-hide-title", "false");
  });

  it("kế toán thấy Chưa ghi nhận khi chưa nhập kho, không lấy updatedAt", async () => {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: {
          ...DETAIL.document,
          priceVisible: true,
          updatedAt: "2026-12-19T10:00:00Z",
        },
        lines: [
          {
            ...DETAIL.lines[0],
            expected: 2,
            qtyDocument: 2,
            scanned: 1,
            posted: 0,
            productUnit: "Cái",
          },
        ],
        operationHistory: [
          {
            id: "create-1",
            action: "CREATE",
            actorName: "Người lập",
            occurredAt: "2026-12-18T03:00:00Z",
            note: "",
          },
        ],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    fireEvent.click(
      await screen.findByRole("tab", { name: "Tổng quan (MISA)" }),
    );
    const overview = screen.getByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    expect(
      within(overview).getByText("Ghi nhận lúc:").parentElement,
    ).toHaveTextContent("Chưa ghi nhận");
    expect(
      within(overview).getByText("Ghi nhận lúc:").parentElement,
    ).not.toHaveTextContent("19/12/2026");
  });

  it("nhân viên kho giữ tab Tổng quan và thẻ Thông tin phiếu, không có thẻ gộp", async () => {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: { ...DETAIL.document, priceVisible: false },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );

    expect(
      await screen.findByRole("tab", { name: "Tổng quan" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Tổng quan (MISA)" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Tổng quan" }));
    const overview = screen.getByRole("tabpanel", { name: "Tổng quan" });
    expect(within(overview).getByText("Thông tin phiếu")).toBeInTheDocument();
    expect(within(overview).queryByText("Ghi nhận lúc")).toBeNull();
    expect(within(overview).queryByText("Kho nhận (WMS)")).toBeNull();
    expect(within(overview).queryByText("Chứng từ đính kèm")).toBeNull();
    expect(screen.getByTestId("attachments-panel")).toHaveAttribute(
      "data-hide-title",
      "false",
    );
  });
});

describe("IN-03 · Kế toán (MISA) từ dữ liệu BE", () => {
  const MISA_ACCOUNTING = {
    state: "SENT",
    availableActions: [
      "SAVE_DRAFT",
      "SAVE_AND_SCAN",
      "EDIT_HEADER",
      "SAVE_AND_RESUBMIT",
      "MARK_DIFF_RESOLVED",
      "RETRY_SYNC",
    ],
    connection: { id: "conn-1", name: "MISA HN - Hoa Nam" },
    header: {
      supplierId: "sup-1",
      supplierName: "Kubota Việt Nam",
      warehouseCode: "KM",
      warehouseName: "Kho máy - Hoa Nam",
      voucherDate: "2026-12-18",
      accountingDate: "2026-12-18",
      voucherNo: "PN00012",
      description: "Mua hàng theo HĐ 164",
      debitAccount: "1561 (theo SKU)",
      creditAccount: "3311",
      vatAccount: "1331",
      purchaseGroupLabel: "1 · Dùng riêng cho SXKD chịu thuế",
    },
    lines: [
      {
        lineId: "L-1",
        sku: "DCH-DRILL-DJZ10A-220V-V1",
        skuName: "Máy khoan DJZ10A",
        lotNo: "L0000251906",
        warehouseId: "WH-1",
        warehouseName: "Kho tổng Hoa Nam",
        debitAccount: "1561",
        creditAccount: "3311",
        qty: 60,
        unit: "Chiếc",
        priceSource: "FIXED",
        priceOptions: { fixed: 1000, last: 950 },
        unitPrice: 1000,
        amount: 60000,
      },
    ],
    events: [
      {
        id: "ev-1",
        occurredAt: "2026-12-18T03:20:00Z",
        message: "Tạo phiếu – MISA nhận đề nghị",
        actorName: "Hệ thống",
      },
    ],
    sentAt: "2026-12-18T03:20:00Z",
    voucherCreatedAt: "2026-12-18T07:20:00Z",
  };

  function mockPostedDetail(misa?: unknown, priceVisible = true) {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: {
          ...DETAIL.document,
          status: "POSTED",
          priceVisible,
          sourceReference: "HD-164",
        },
        lines: [
          {
            ...DETAIL.lines[0],
            expected: 60,
            qtyDocument: 60,
            scanned: 60,
            posted: 60,
            remaining: 0,
            productUnit: "Chiếc",
          },
        ],
        operationHistory: [
          {
            id: "post-1",
            action: "POST",
            actorName: "Nguyễn Văn Kho",
            occurredAt: "2026-12-18T03:42:00Z",
            note: "",
          },
        ],
        ...(misa ? { misa } : {}),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("không có detail.misa thì không có khối Kế toán (MISA)", async () => {
    mockPostedDetail();
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    const overview = await screen.findByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    expect(within(overview).queryByText(/Kế toán \(MISA\)/)).toBeNull();
    expect(within(overview).queryByText("Chứng từ MISA")).toBeNull();
    expect(within(overview).getByText("Ghi nhận lúc:")).toBeInTheDocument();
  });

  it("kế toán thấy thông báo MISA, đầu phiếu, Hàng tiền rồi nhật ký", async () => {
    mockPostedDetail(MISA_ACCOUNTING);
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    const overview = await screen.findByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    const heading = within(overview).getByRole("heading", {
      level: 2,
      name: "Kế toán (MISA)",
    });
    const banner = within(overview).getByRole("alert");
    expect(banner).toHaveTextContent("Đã tự gửi đề nghị lúc 18/12/2026 10:20");
    const header = within(overview).getByText("Số chứng từ");
    const table = within(overview).getByRole("heading", {
      level: 3,
      name: "Hàng tiền",
    });
    const history = within(overview).getByRole("button", {
      name: /Nhật ký đồng bộ MISA/,
    });

    const follows = (first: Element, second: Element) =>
      Boolean(
        first.compareDocumentPosition(second) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    expect(follows(heading, banner)).toBe(true);
    expect(follows(banner, header)).toBe(true);
    expect(follows(header, table)).toBe(true);
    expect(follows(table, history)).toBe(true);
    expect(within(overview).getByText("Kubota Việt Nam")).toBeInTheDocument();
  });

  it("NV kho không thấy khối MISA dù payload có", async () => {
    mockPostedDetail(MISA_ACCOUNTING, false);
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    expect(
      await screen.findByRole("tab", { name: "Tổng quan" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Tổng quan (MISA)" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Tổng quan" }));
    const overview = screen.getByRole("tabpanel", { name: "Tổng quan" });
    expect(within(overview).getByText("Thông tin phiếu")).toBeInTheDocument();
    expect(within(overview).queryByText(/Kế toán \(MISA\)/)).toBeNull();
    expect(within(overview).queryByText("Chứng từ MISA")).toBeNull();
    expect(within(overview).queryByText("L0000251906")).toBeNull();
    expect(
      screen.queryByText("Chờ kế toán sinh chứng từ trên MISA."),
    ).toBeNull();
  });

  it("bấm Sửa ở SENT mở khóa chỉnh header, chọn nguồn giá ghi nhận vào draft", async () => {
    mockPostedDetail(MISA_ACCOUNTING);
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    const overview = await screen.findByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    expect(
      within(overview).getByText("Mua hàng theo HĐ 164"),
    ).toBeInTheDocument();
    expect(within(overview).queryByLabelText("Diễn giải")).toBeNull();
    expect(
      within(overview).queryByRole("combobox", { name: "Nguồn đơn giá 1" }),
    ).toBeNull();

    fireEvent.click(within(overview).getByRole("button", { name: "Sửa" }));
    expect(within(overview).queryByRole("button", { name: "Sửa" })).toBeNull();
    const description = within(overview).getByLabelText("Diễn giải");
    fireEvent.change(description, { target: { value: "Nội dung mới" } });
    expect(description).toHaveValue("Nội dung mới");

    fireEvent.mouseDown(
      within(overview).getByRole("combobox", { name: "Nguồn đơn giá 1" }),
    );
    fireEvent.click(
      await screen.findByRole("option", { name: "Nhập giá khác" }),
    );
    const price = await within(overview).findByRole("textbox", {
      name: "Đơn giá 1",
    });
    fireEvent.change(price, { target: { value: "1234" } });
    expect(within(overview).getByLabelText("Diễn giải")).toHaveValue(
      "Nội dung mới",
    );
    // Tổng ở đầu phiếu và Thành tiền của dòng cùng đổi theo.
    expect(within(overview).getAllByText("74.040")).toHaveLength(2);
    expect(within(overview).getByText("74.040 đ")).toBeInTheDocument();
  });

  it("CREATED không có nút/ô sửa dù availableActions có EDIT_HEADER", async () => {
    mockPostedDetail({ ...MISA_ACCOUNTING, state: "CREATED" });
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    const overview = await screen.findByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    expect(within(overview).queryByRole("button", { name: "Sửa" })).toBeNull();
    expect(within(overview).queryByLabelText("Diễn giải")).toBeNull();
    expect(within(overview).queryAllByRole("combobox")).toHaveLength(0);
    expect(
      within(overview).getByText("Mua hàng theo HĐ 164"),
    ).toBeInTheDocument();
    expect(within(overview).getByRole("alert")).toHaveTextContent(
      "MISA đã sinh chứng từ lúc 18/12/2026 14:20",
    );
  });

  const ALL_ACTIONS = [
    "SAVE_DRAFT",
    "SAVE_AND_SCAN",
    "EDIT_HEADER",
    "SAVE_AND_RESUBMIT",
    "MARK_DIFF_RESOLVED",
    "RETRY_SYNC",
    "REVERSE",
  ];

  it("footer MISA đúng nút và ghi chú từng trạng thái", async () => {
    const cases: Array<{
      state: string;
      note: string;
      buttons: string[];
      absent: string[];
    }> = [
      {
        state: "MISSING",
        note: "Gửi MISA thành công mới tạo phiếu.",
        buttons: ["Lưu nháp", "Lưu & quét hàng"],
        absent: ["Hủy sửa", "Lưu & gửi lại", "Đã xử lý trên MISA"],
      },
      {
        state: "READY",
        note: "Gửi MISA thành công mới tạo phiếu.",
        buttons: ["Lưu nháp", "Lưu & quét hàng"],
        absent: ["Hủy sửa", "Lưu & gửi lại", "Đã xử lý trên MISA"],
      },
      {
        state: "CREATED",
        note: "Đã khóa – chứng từ đã hạch toán trên MISA.",
        buttons: [],
        absent: [
          "Lưu nháp",
          "Lưu & quét hàng",
          "Hủy sửa",
          "Lưu & gửi lại",
          "Đã xử lý trên MISA",
        ],
      },
      {
        state: "DIFF",
        note: "Chứng từ MISA đã khóa – điều chỉnh trên MISA.",
        buttons: ["Đã xử lý trên MISA"],
        absent: ["Lưu nháp", "Lưu & quét hàng", "Hủy sửa", "Lưu & gửi lại"],
      },
      {
        state: "ERROR",
        note: "Cập nhật lỗi sau 3 lần tự thử.",
        buttons: ["Lưu & gửi lại"],
        absent: [
          "Lưu nháp",
          "Lưu & quét hàng",
          "Hủy sửa",
          "Đã xử lý trên MISA",
        ],
      },
      {
        state: "IMPORT",
        note: "Không gửi sang MISA.",
        buttons: [],
        absent: [
          "Lưu nháp",
          "Lưu & quét hàng",
          "Hủy sửa",
          "Lưu & gửi lại",
          "Đã xử lý trên MISA",
        ],
      },
    ];

    for (const { state, note, buttons, absent } of cases) {
      mockPostedDetail({
        ...MISA_ACCOUNTING,
        state,
        availableActions: ALL_ACTIONS,
      });
      const view = renderWithProviders(
        <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
      );
      expect(await screen.findByText(note)).toBeInTheDocument();
      for (const name of buttons) {
        expect(screen.getByRole("button", { name })).toBeInTheDocument();
      }
      for (const name of absent) {
        expect(screen.queryByRole("button", { name })).toBeNull();
      }
      view.unmount();
    }

    mockPostedDetail({
      ...MISA_ACCOUNTING,
      state: "SENT",
      availableActions: ALL_ACTIONS,
    });
    const sent = renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    expect(
      await screen.findByText("Chờ kế toán sinh chứng từ trên MISA."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hủy sửa" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu & gửi lại" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
    expect(
      screen.queryByText("Chờ kế toán sinh chứng từ trên MISA."),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Hủy sửa" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Lưu & gửi lại" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hủy sửa" }));
    expect(
      screen.getByText("Chờ kế toán sinh chứng từ trên MISA."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hủy sửa" })).toBeNull();
    sent.unmount();
  });

  it("Lưu & quét hàng bị chặn khi thiếu giá", async () => {
    mockPostedDetail({
      ...MISA_ACCOUNTING,
      state: "MISSING",
      availableActions: ALL_ACTIONS,
      lines: [
        {
          ...MISA_ACCOUNTING.lines[0],
          priceSource: undefined,
          unitPrice: null,
        },
      ],
    });
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    expect(
      await screen.findByRole("button", { name: "Lưu & quét hàng" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Lưu nháp" })).toBeEnabled();
  });

  it("Lưu nháp phần kế toán gửi send=false; MISA từ chối khi gửi thì hiện lỗi, giữ màn hình", async () => {
    mockPostedDetail({
      ...MISA_ACCOUNTING,
      state: "MISSING",
      availableActions: ALL_ACTIONS,
    });
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Sửa" }));
    fireEvent.change(await screen.findByLabelText("Diễn giải"), {
      target: { value: "Diễn giải mới" },
    });
    saveMisa.mockResolvedValueOnce({ id: "IN-1" });
    fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
    await waitFor(() => expect(saveMisa).toHaveBeenCalledTimes(1));
    expect(saveMisa.mock.calls[0][0]).toMatchObject({
      id: "IN-1",
      payload: { send: false, header: { journal_memo: "Diễn giải mới" } },
    });

    saveMisa.mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          success: false,
          error: {
            code: "INBOUND_MISA_REJECTED",
            message: "MISA từ chối.",
            details: { misa_message: "InvalidPostedDate" },
          },
        },
      },
    });
    const submit = screen.getByRole("button", { name: "Lưu & quét hàng" });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    expect(await screen.findByText("InvalidPostedDate")).toBeInTheDocument();
    expect(saveMisa.mock.calls[1][0]).toMatchObject({
      payload: { send: true },
    });
  });

  it("phiếu nháp chưa gửi MISA: khóa quét, chỉ sang nút sửa phiếu", async () => {
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: { ...DETAIL.document, status: "DRAFT", misaDraft: true },
      },
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useInboundDetail>);
    const onEdit = vi.fn();
    const { container } = renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} onEdit={onEdit} />,
    );
    expect(
      await screen.findByText("Phiếu nháp – chưa gửi MISA nên chưa quét được"),
    ).toBeVisible();
    expect(
      container.ownerDocument.querySelector(".hn-inbound-scan-input-card"),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sửa phiếu nháp" }));
    expect(onEdit).toHaveBeenCalled();
  });

  it("bấm nút gọi onMisaAction với đúng action + draft", async () => {
    const onMisaAction = vi.fn();
    mockPostedDetail({
      ...MISA_ACCOUNTING,
      state: "MISSING",
      availableActions: ALL_ACTIONS,
    });
    const missing = renderWithProviders(
      <InboundScanModal
        documentId="IN-1"
        onClose={vi.fn()}
        onMisaAction={onMisaAction}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nháp" }));
    expect(onMisaAction).toHaveBeenCalledWith(
      "SAVE_DRAFT",
      expect.objectContaining({
        header: expect.objectContaining({
          description: "Mua hàng theo HĐ 164",
        }),
        lines: expect.objectContaining({
          "L-1": expect.objectContaining({
            priceSource: "FIXED",
            unitPrice: 1000,
          }),
        }),
      }),
    );
    missing.unmount();

    const resubmit = vi.fn();
    mockPostedDetail({
      ...MISA_ACCOUNTING,
      state: "SENT",
      availableActions: ALL_ACTIONS,
    });
    const sent = renderWithProviders(
      <InboundScanModal
        documentId="IN-1"
        onClose={vi.fn()}
        onMisaAction={resubmit}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Sửa" }));
    fireEvent.change(screen.getByLabelText("Diễn giải"), {
      target: { value: "Sửa rồi gửi lại" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu & gửi lại" }));
    expect(resubmit).toHaveBeenCalledWith(
      "SAVE_AND_RESUBMIT",
      expect.objectContaining({
        header: expect.objectContaining({ description: "Sửa rồi gửi lại" }),
      }),
    );
    sent.unmount();
  });

  it("no MISA → không có nút/ghi chú MISA", async () => {
    mockPostedDetail();
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await screen.findByRole("tabpanel", { name: "Tổng quan (MISA)" });
    for (const note of [
      "Gửi MISA thành công mới tạo phiếu.",
      "Đang gửi sang MISA…",
      "Chờ kế toán sinh chứng từ trên MISA.",
      "Đã khóa – chứng từ đã hạch toán trên MISA.",
      "Chứng từ MISA đã khóa – điều chỉnh trên MISA.",
      "Cập nhật lỗi sau 3 lần tự thử.",
      "Không gửi sang MISA.",
    ]) {
      expect(screen.queryByText(note)).toBeNull();
    }
    for (const name of [
      "Lưu nháp",
      "Lưu & quét hàng",
      "Hủy sửa",
      "Lưu & gửi lại",
      "Đã xử lý trên MISA",
    ]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });
});

describe("IN-03 · Đảo phiếu ở footer chi tiết", () => {
  function mockDetail(status: "POSTED" | "SCANNING") {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: {
          ...DETAIL.document,
          status,
          priceVisible: true,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    grant([
      P.INBOUND_VIEW,
      P.INBOUND_SCAN,
      P.INBOUND_CREATE,
      P.INBOUND_POST,
      P.REVERSAL_POST,
    ]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("POSTED + quyền đảo hiện nút Đảo phiếu và gọi onReverse", async () => {
    mockDetail("POSTED");
    const onReverse = vi.fn();
    renderWithProviders(
      <InboundScanModal
        documentId="IN-1"
        onClose={vi.fn()}
        onReverse={onReverse}
      />,
    );
    const button = await screen.findByRole("button", { name: /Đảo phiếu/ });
    fireEvent.click(button);
    expect(onReverse).toHaveBeenCalledOnce();
  });

  it("không có quyền đảo thì không có nút Đảo phiếu", async () => {
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
    mockDetail("POSTED");
    renderWithProviders(
      <InboundScanModal
        documentId="IN-1"
        onClose={vi.fn()}
        onReverse={vi.fn()}
      />,
    );
    await screen.findByRole("tabpanel", { name: "Tổng quan (MISA)" });
    expect(screen.queryByRole("button", { name: /Đảo phiếu/ })).toBeNull();
  });

  it("chưa POSTED thì không có nút Đảo phiếu dù có quyền", async () => {
    mockDetail("SCANNING");
    renderWithProviders(
      <InboundScanModal
        documentId="IN-1"
        onClose={vi.fn()}
        onReverse={vi.fn()}
      />,
    );
    await screen.findByRole("tab", { name: "Quét hàng" });
    expect(screen.queryByRole("button", { name: /Đảo phiếu/ })).toBeNull();
  });
});

describe("IN-03 · In phiếu ở footer chi tiết", () => {
  function mockDetail(status: "POSTED" | "SCANNING") {
    mockHooks();
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        ...DETAIL,
        document: {
          ...DETAIL.document,
          status,
          priceVisible: true,
          postingDate: "2026-12-18",
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(printElement).mockReturnValue(new Promise(() => {}));
    grant([P.INBOUND_VIEW, P.INBOUND_SCAN, P.INBOUND_CREATE, P.INBOUND_POST]);
  });

  afterEach(() => {
    cleanupTestState();
  });

  it("POSTED có nút In phiếu và bấm gọi printElement với tiêu đề mã phiếu", async () => {
    mockDetail("POSTED");
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    const button = await screen.findByRole("button", { name: "In phiếu" });
    fireEvent.click(button);

    expect(printElement).toHaveBeenCalledTimes(1);
    const [node, options] = vi.mocked(printElement).mock.calls[0];
    expect(options).toEqual({ title: "Phieu_nhap_IN-20260810-003" });
    expect(node).toHaveTextContent("Phiếu nhập kho");
    expect(node).toHaveTextContent("IN-20260810-003");
    expect(node).toHaveTextContent("Máy khoan DJZ10A");
    expect(node).toHaveTextContent("Kho tổng Hoa Nam");
  });

  it("chưa POSTED thì không có nút In phiếu", async () => {
    mockDetail("SCANNING");
    renderWithProviders(
      <InboundScanModal documentId="IN-1" onClose={vi.fn()} />,
    );
    await screen.findByRole("tab", { name: "Quét hàng" });
    expect(screen.queryByRole("button", { name: "In phiếu" })).toBeNull();
  });
});
