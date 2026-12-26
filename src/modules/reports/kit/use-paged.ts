import { useMemo, useState } from "react";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";

/** Cắt trang phía trình duyệt; đổi bộ lọc thì về trang 1. */
export function usePaged<T>(rows: T[], resetKey: string) {
  const [pageSize, setPageSize] = useState<number>(TABLE_PAGE_SIZE_OPTIONS[0]);
  const [state, setState] = useState({ page: 1, resetKey });
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(
    state.resetKey === resetKey ? state.page : 1,
    pageCount,
  );
  const offset = (page - 1) * pageSize;
  return {
    rows: useMemo(
      () => rows.slice(offset, offset + pageSize),
      [rows, offset, pageSize],
    ),
    all: rows,
    total: rows.length,
    page,
    pageSize,
    offset,
    setPage: (next: number) => setState({ page: next, resetKey }),
    setPageSize: (next: number) => {
      setPageSize(next);
      setState({ page: 1, resetKey });
    },
  };
}

export type Paging = Omit<ReturnType<typeof usePaged<unknown>>, "rows" | "all">;
