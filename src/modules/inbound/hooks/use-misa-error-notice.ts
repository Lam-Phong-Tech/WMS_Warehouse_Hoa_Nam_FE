import { useEffect, useState } from "react";
import { useAuthStore } from "@/shared/store/auth.store";

function readSeen(key: string): number {
  try {
    return Number(window.sessionStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Pop-up báo phiếu nhập gửi MISA lỗi: mỗi phiên trình duyệt báo một lần, có thêm
 * phiếu lỗi mới thì báo lại. `count` là `undefined` khi chưa biết số lỗi.
 */
export function useMisaErrorNotice(count: number | undefined) {
  const userId = useAuthStore((state) => state.user?.id);
  const key = `hn.inbound.misaErrorsSeen.${userId ?? ""}`;
  const [seen, setSeen] = useState(() => readSeen(key));
  // Đã sửa bớt phiếu lỗi thì hạ mốc, để phiếu lỗi mới sau đó vẫn được báo.
  if (count !== undefined && count < seen) setSeen(count);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(key, String(seen));
    } catch {
      // Trình duyệt chặn lưu: pop-up chỉ hiện lại khi mở lại trang.
    }
  }, [key, seen]);
  return {
    open: count !== undefined && count > seen,
    dismiss: () => setSeen(count ?? 0),
  };
}
