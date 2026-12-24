/** Bản ghi "Chờ MISA tạo" của SKU, đơn vị tính, Nhóm VTHH: máy chủ tự hỏi lại MISA mỗi phút. */
export interface MisaPendingLink {
  state: string;
  pushed_at?: string | null;
}

const REFETCH_MS = 20_000;
const OVERDUE_MS = 30 * 60_000;
/** Quá mốc này máy chủ thôi tự hỏi (BE MisaCatalogPendingSync). */
const GIVE_UP_MS = 24 * 60 * 60_000;

function waitedMs(link: MisaPendingLink): number {
  const sent = link.pushed_at ? Date.parse(link.pushed_at) : Number.NaN;
  return Number.isNaN(sent) ? 0 : Date.now() - sent;
}

/** MISA đã nhận từ lâu mà vẫn chưa tạo: thường là MISA từ chối ngầm, cần người kiểm tra. */
export function isMisaPendingOverdue(link: MisaPendingLink): boolean {
  return link.state === "PENDING" && waitedMs(link) > OVERDUE_MS;
}

/** Còn mục đang chờ thì đọc lại định kỳ để trạng thái tự đổi trên màn hình. */
export function misaPendingRefetch(links: MisaPendingLink[]): number | false {
  return links.some(
    (link) => link.state === "PENDING" && waitedMs(link) < GIVE_UP_MS,
  )
    ? REFETCH_MS
    : false;
}
