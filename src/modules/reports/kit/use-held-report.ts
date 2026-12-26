import { useEffect, useState } from "react";

/** Hộp nhớ ngoài React: ghi vào đây không làm vẽ lại. */
class Holder<T> {
  private value: T | null = null;
  read = () => this.value;
  write = (value: T) => {
    this.value = value;
  };
}

/**
 * Giữ kết quả đủ gần nhất, để đổi kỳ chỉ làm mờ số cũ chứ không quay về vòng
 * chờ. Không đặt state nên `value` đổi tham chiếu ở mỗi lần vẽ cũng không gây
 * vẽ lại vô hạn.
 */
export function useHeldReport<T extends object>(
  value: T,
  ready: boolean,
): T | null {
  const [holder] = useState(() => new Holder<T>());
  useEffect(() => {
    if (ready) holder.write(value);
  }, [holder, ready, value]);
  return ready ? value : holder.read();
}
