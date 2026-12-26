/** Phần nhỏ dùng chung của form chứng từ bán hàng và form phiếu xuất kho. */

export const customerKey = (row: { source: string; ref: string | null }) =>
  `${row.source}:${row.ref ?? ""}`;
export const customerText = (row: { code: string | null; name: string }) =>
  row.code ? `${row.code} · ${row.name}` : row.name;

interface FailureBody {
  message?: string;
  error?: {
    details?: { draft?: { id: string; invoice_no: string; version: number } };
  };
}
const failureBody = (error: unknown): FailureBody | undefined =>
  (error as { response?: { data?: FailureBody } }).response?.data;

/** Câu lỗi nghiệp vụ của máy chủ, không ghép thêm mã và chi tiết kỹ thuật đi kèm. */
export const serverMessage = (error: unknown) =>
  failureBody(error)?.error?.details ? failureBody(error)?.message : undefined;

/** Gửi MISA không được nhưng nháp đã lưu: máy chủ trả kèm nháp đó trong `details.draft`. */
export const savedDraft = (error: unknown) =>
  failureBody(error)?.error?.details?.draft ?? null;
