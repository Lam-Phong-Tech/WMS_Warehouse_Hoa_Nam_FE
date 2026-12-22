import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockAxiosError } from "@/shared/api/api-error";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { ScanImportItem } from "../components/inbound-scan-excel";
import {
  fetchInboundDetail,
  scanInboundDocument,
} from "../services/inboundService";
import { useInboundScanImport } from "./use-inbound-scan-import";

vi.mock("../services/inboundService", () => ({
  fetchInboundDetail: vi.fn(),
  scanInboundDocument: vi.fn(),
}));

const t = ((key: string) => key) as unknown as TranslateFn;
const item = (row: number) =>
  ({ row, payload: `P${row}`, quantity: 1, lotNo: "" }) as ScanImportItem;
const failure = (status: number, code: string) =>
  createMockAxiosError({
    status,
    data: { success: false, message: code, error_code: code },
  });
const scan = vi.mocked(scanInboundDocument);
const refresh = vi.fn().mockResolvedValue(undefined);
const setup = () =>
  renderHook(() => useInboundScanImport("IN-1", t, refresh)).result;

describe("useInboundScanImport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    refresh.mockResolvedValue(undefined);
  });

  it("records rows one by one with the version returned by the previous row", async () => {
    scan
      .mockResolvedValueOnce([{ version: 6 }] as never)
      .mockResolvedValueOnce([{ version: 7 }] as never);
    const hook = setup();
    await act(() => hook.current.start([item(2), item(3)], 5));
    expect(scan.mock.calls.map((call) => call[2]?.ifMatch)).toEqual([5, 6]);
    expect(scan.mock.calls[0][2]?.entrySource).toBe("EXCEL_IMPORT");
    expect(hook.current.run).toMatchObject({ status: "done", processed: 2 });
    expect(refresh).toHaveBeenLastCalledWith(true);
  });

  it("keeps going after a rejected row", async () => {
    scan
      .mockRejectedValueOnce(failure(422, "SCAN_EXCEEDS_REQUIRED"))
      .mockResolvedValueOnce([{ version: 6 }] as never);
    const hook = setup();
    await act(() => hook.current.start([item(2), item(3)], 5));
    expect(hook.current.run?.status).toBe("done");
    expect(hook.current.run?.rejected.map((row) => row.item.row)).toEqual([2]);
  });

  it("reloads a stale version and retries with the same idempotency key", async () => {
    scan
      .mockRejectedValueOnce(failure(409, "STALE_VERSION"))
      .mockResolvedValueOnce([{ version: 10 }] as never);
    vi.mocked(fetchInboundDetail).mockResolvedValue({
      document: { version: 9 },
    } as never);
    const hook = setup();
    await act(() => hook.current.start([item(2)], 5));
    expect(scan.mock.calls[1][2]?.ifMatch).toBe(9);
    expect(scan.mock.calls[1][2]?.idempotencyKey).toBe(
      scan.mock.calls[0][2]?.idempotencyKey,
    );
    expect(hook.current.run?.status).toBe("done");
  });

  it("stops when the document can no longer be scanned", async () => {
    scan.mockRejectedValueOnce(failure(409, "STATE_CONFLICT"));
    const hook = setup();
    await act(() => hook.current.start([item(2), item(3)], 5));
    expect(scan).toHaveBeenCalledTimes(1);
    expect(hook.current.run).toMatchObject({ status: "stopped", processed: 0 });
    expect(hook.current.run?.stopReason).toBeTruthy();
  });
});
