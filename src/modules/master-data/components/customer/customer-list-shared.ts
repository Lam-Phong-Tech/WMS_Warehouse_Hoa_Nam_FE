/** Dùng chung cho danh sách khách hàng, nhà cung cấp và danh sách MISA chưa đồng bộ. */
import { useEffect, useState } from "react";
import type { CustomerRow } from "@/modules/master-data/services/customer.service";

/** Tổ chức: người liên hệ và số của họ, thiếu thì số cơ quan. Cá nhân: số của chính khách. */
export function contactOf(
  row: Pick<CustomerRow, "kind" | "phone" | "landline" | "contact_name">,
) {
  const phone = row.phone || row.landline || "";
  const name = row.kind === "ORGANIZATION" ? (row.contact_name ?? "") : "";
  return { main: name || phone, sub: name ? phone : "" };
}

/** MISA không phân biệt hoa/thường trong mã. */
export const sameCode = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("vi") === b.trim().toLocaleLowerCase("vi");

export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
