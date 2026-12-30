import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Copy } from "@/shared/i18n/useCopy";
import {
  INTAKE_NUMBER_PATTERN,
  getIntakeNumbers,
} from "../services/warranty-intake.service";

const QUERY_KEY = ["warranty-intake", "numbers"];

/**
 * Mã phiếu bảo hành trên form: mã kế tiếp do máy chủ báo trước (cấp chính thức lúc lưu),
 * hoặc mã người dùng tự nhập. `codes` là các mã sẽ dùng, tăng dần.
 */
export function useIntakeNumbers(count: number, copy: Copy) {
  const [typed, setTyped] = useState<string | null>(null);
  const auto = useQuery({
    meta: { loading: "background" },
    queryKey: [...QUERY_KEY, "", count],
    queryFn: () => getIntakeNumbers(count),
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const autoCode = auto.data?.codes[0] ?? "";
  /** Mã tự nhập khác mã kế tiếp; rỗng = để máy chủ cấp. */
  const custom = typed && typed !== autoCode ? typed : "";
  const wellFormed = INTAKE_NUMBER_PATTERN.test(custom);
  const own = useQuery({
    meta: { loading: "background" },
    queryKey: [...QUERY_KEY, custom, count],
    queryFn: () => getIntakeNumbers(count, custom),
    enabled: wellFormed,
    // Thêm, bớt máy thì giữ các mã đang hiện; đổi mã đầu tiên thì không.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === custom ? previous : undefined,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const usedMessage = (code: string) =>
    copy(
      `Mã ${code} đã được dùng. Nhập mã khác.`,
      `${code} is already in use. Enter another number.`,
    );
  let error = "";
  if (custom && !wellFormed)
    error = copy(
      "Mã phải có dạng HSBH và ít nhất 5 chữ số, ví dụ HSBH00001.",
      "The number must be HSBH followed by at least 5 digits, e.g. HSBH00001.",
    );
  else if (custom && own.data?.from_used) error = usedMessage(custom);
  const codes = error ? [] : ((custom ? own.data : auto.data)?.codes ?? []);

  return {
    value: typed ?? autoCode,
    autoCode,
    custom,
    /** Mã hiện cạnh tiêu đề. */
    current: custom || autoCode,
    codes,
    error,
    usedMessage,
    setTyped,
    /** Xóa trắng hoặc gõ đúng mã kế tiếp thì trở lại mã tự động. */
    settle: () => {
      if (!custom) setTyped(null);
    },
    refresh: () => void auto.refetch(),
  };
}
