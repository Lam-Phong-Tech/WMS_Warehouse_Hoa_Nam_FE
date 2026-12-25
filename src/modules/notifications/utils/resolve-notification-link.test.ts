import { describe, expect, it } from "vitest";
import { resolveNotificationLink } from "./resolve-notification-link";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";

function makeItem(overrides: Partial<NotificationItem>): NotificationItem {
  return {
    id: "recip-1",
    notification_id: "notif-1",
    event_key: "inbound.completed",
    title: "t",
    body: "b",
    severity: "info",
    source_module: "warehouse",
    subject_type: "stock_document",
    subject_id: "doc-1",
    actor_id: null,
    actor_name: null,
    payload: null,
    read_at: null,
    created_at: "2026-08-27T00:00:00Z",
    ...overrides,
  };
}

describe("resolveNotificationLink", () => {
  it("maps inbound.* to inbound detail screen", () => {
    const link = resolveNotificationLink(
      makeItem({ event_key: "inbound.completed", subject_id: "doc-1" }),
    );
    expect(link).toEqual({
      path: "/inbound?screen=IN-03&id=doc-1",
      label: "Xem phiếu nhập",
    });
  });

  it("đưa thông báo chờ bổ sung thông tin SKU thẳng vào màn quét của phiếu đó", () => {
    // Nút "Bổ sung thông tin" nằm trong màn IN-03, nên bấm vào chuông phải mở
    // đúng chỗ làm việc chứ không phải danh sách chung.
    const link = resolveNotificationLink(
      makeItem({ event_key: "inbound.sku_info_pending", subject_id: "doc-9" }),
    );
    expect(link).toEqual({
      path: "/inbound?screen=IN-03&id=doc-9",
      label: "Xem phiếu nhập",
    });
  });

  it("mở đúng SKU vừa liên kết MISA; báo gộp nhiều SKU thì không có nút", () => {
    const linked = { event_key: "sku.misa_linked", subject_type: "sku" };
    expect(
      resolveNotificationLink(makeItem({ ...linked, subject_id: "sku-1" })),
    ).toEqual({ path: "/master-data/skus?sku_id=sku-1", label: "Xem SKU" });
    expect(
      resolveNotificationLink(makeItem({ ...linked, subject_id: null })),
    ).toBeNull();
  });

  it("mở chứng từ bán hàng; đề nghị thừa không còn chứng từ thì không có nút", () => {
    const sales = { event_key: "sales.misa_attention" };
    expect(
      resolveNotificationLink(makeItem({ ...sales, subject_id: "inv-1" })),
    ).toEqual({
      path: "/sales/invoices?id=inv-1",
      label: "Xem chứng từ bán hàng",
    });
    expect(
      resolveNotificationLink(makeItem({ ...sales, subject_id: null })),
    ).toBeNull();
  });

  it("maps outbound.* to outbound detail screen", () => {
    const link = resolveNotificationLink(
      makeItem({ event_key: "outbound.posted", subject_id: "doc-2" }),
    );
    expect(link).toEqual({
      path: "/outbound?screen=OUT-02&id=doc-2",
      label: "Xem phiếu xuất",
    });
  });

  it("maps reversal.* to reversal detail screen", () => {
    const link = resolveNotificationLink(
      makeItem({ event_key: "reversal.posted", subject_id: "rev-1" }),
    );
    expect(link).toEqual({
      path: "/reverse?screen=REV-02&id=rev-1",
      label: "Xem phiếu điều chỉnh",
    });
  });

  it("maps warranty.* to warranty case detail screen", () => {
    const link = resolveNotificationLink(
      makeItem({ event_key: "warranty.case_created", subject_id: "case-1" }),
    );
    expect(link).toEqual({
      path: "/warranty?screen=WAR-03&id=case-1",
      label: "Xem hồ sơ bảo hành",
    });
  });

  it("returns null for event types without an unambiguous target", () => {
    expect(
      resolveNotificationLink(
        makeItem({
          event_key: "role.permissions_changed",
          subject_type: "role",
        }),
      ),
    ).toBeNull();
    expect(
      resolveNotificationLink(
        makeItem({ event_key: "stock.shortage_detected" }),
      ),
    ).toBeNull();
  });

  it("returns null when subject_id is missing", () => {
    expect(
      resolveNotificationLink(
        makeItem({ event_key: "inbound.completed", subject_id: null }),
      ),
    ).toBeNull();
  });

  it("returns null when current content access is denied", () => {
    expect(
      resolveNotificationLink(
        makeItem({
          event_key: "inbound.completed",
          subject_id: "doc-1",
          content_access: "DENIED",
        }),
      ),
    ).toBeNull();
  });
});
