/** Dùng chung cho danh sách khách hàng và danh sách khách MISA chưa đồng bộ. */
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
