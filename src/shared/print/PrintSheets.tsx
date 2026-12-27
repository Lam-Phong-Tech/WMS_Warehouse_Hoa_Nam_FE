/** In các tờ phiếu ra máy in, mỗi phiếu bắt đầu ở một trang mới. Chỉ hiện khi in. */
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { PrintSheetView } from "./PrintSheetView";
import type { PrintSheet } from "./print-sheet";

export function PrintSheets({
  sheets,
  title,
  onDone,
}: {
  sheets: PrintSheet[];
  /** Trình duyệt lấy tên này làm tên file khi người dùng chọn "Lưu thành PDF". */
  title: string;
  onDone: () => void;
}) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    // Chờ một nhịp vẽ để bản in đã nằm trong trang trước khi mở hộp in.
    const timer = window.setTimeout(() => {
      const pageTitle = document.title;
      document.title = title;
      try {
        window.print();
      } finally {
        document.title = pageTitle;
        done.current();
      }
    }, 50);
    return () => window.clearTimeout(timer);
  }, [title]);
  return createPortal(
    <div className="si-print-root" aria-hidden="true">
      {sheets.map((sheet) => (
        <PrintSheetView key={sheet.code} sheet={sheet} />
      ))}
    </div>,
    document.body,
  );
}
