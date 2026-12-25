import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLanguageStore } from "@/shared/i18n/language.store";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import { NotificationDetailModal } from "./NotificationDetailModal";

const UUID = "01a26365-4000-7361-b096-0e45441bc16c";
const account: NotificationItem = {
  id: "1",
  notification_id: "n1",
  event_key: "user.account_changed",
  title: "Tài khoản mới được tạo",
  body: "Một tài khoản người dùng mới vừa được tạo trong hệ thống.",
  severity: "info",
  source_module: "auth",
  subject_type: "user",
  subject_id: UUID,
  actor_id: "a",
  actor_name: "Quản trị viên",
  payload: { user_id: UUID, action: "CREATE" },
  read_at: null,
  created_at: "2026-12-11T04:38:00Z",
};
const receipt: NotificationItem = {
  ...account,
  event_key: "inbound.completed",
  title: "Đã hoàn tất nhập kho",
  body: "Phiếu nhập NK00008 đã hoàn tất.",
  source_module: "warehouse",
  subject_type: "stock_document",
  actor_name: null,
  payload: { document_id: UUID, doc_no: "NK00008", warehouse_id: "wh" },
};
const Path = () => {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
};
const show = (item: NotificationItem | null, onClose = vi.fn()) => {
  const ui = (next: NotificationItem | null) => (
    <MemoryRouter>
      <NotificationDetailModal item={next} onClose={onClose} />
      <Path />
    </MemoryRouter>
  );
  const view = render(ui(item));
  return { onClose, set: (next: typeof item) => view.rerender(ui(next)) };
};
const rows = () =>
  screen
    .getAllByRole("term")
    .map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);

describe("Hộp chi tiết thông báo", () => {
  beforeEach(() => useLanguageStore.setState({ language: "vi" }));

  it("chỉ hiện thông tin người dùng cần, thời gian một lần, không có mã kỹ thuật", () => {
    show(account);
    const dialog = screen.getByRole("dialog", {
      name: /Tài khoản mới được tạo/,
    });
    expect(rows()).toEqual([
      "Người thực hiện: Quản trị viên",
      "Thuộc phần: Tài khoản & phân quyền",
    ]);
    expect(dialog.textContent?.match(/11-12-2026/g)).toHaveLength(1);
    expect(dialog).not.toHaveTextContent(/01a26365|CREATE|Chưa đọc/);
    expect(screen.queryByRole("button", { name: /^Xem/ })).toBeNull();
  });

  it("thông báo có phiếu thì hiện số phiếu, trạng thái và mở được phiếu", () => {
    const { onClose } = show(receipt);
    expect(rows()).toEqual([
      "Số phiếu: NK00008",
      "Trạng thái: Đã nhập kho",
      "Người thực hiện: Hệ thống",
      "Thuộc phần: Nhập kho",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Xem phiếu nhập" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status", { hidden: true })).toHaveTextContent(
      `id=${UUID}`,
    );
  });

  it("không có quyền xem nội dung thì không lộ số phiếu", () => {
    show({ ...receipt, content_access: "DENIED" });
    expect(screen.getByRole("dialog")).not.toHaveTextContent("NK00008");
    expect(screen.queryByRole("button", { name: /^Xem/ })).toBeNull();
  });

  it("đóng rồi mở thông báo khác thì hiện đúng nội dung mới", () => {
    const { set } = show(account);
    set(null);
    set(receipt);
    expect(
      screen.getByRole("dialog", { name: /Đã hoàn tất nhập kho/ }),
    ).toHaveTextContent("NK00008");
  });
});
