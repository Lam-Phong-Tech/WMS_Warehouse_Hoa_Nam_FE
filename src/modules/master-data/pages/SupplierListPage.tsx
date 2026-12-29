/** NCC-01 Nhà cung cấp: cùng danh sách, form và phần MISA với trang Khách hàng. */
import {
  PartnerPartyContext,
  SUPPLIER_PARTY,
} from "@/modules/master-data/components/customer/partner-party";
import CustomerListPage from "./CustomerListPage";

export default function SupplierListPage() {
  return (
    <PartnerPartyContext.Provider value={SUPPLIER_PARTY}>
      <CustomerListPage />
    </PartnerPartyContext.Provider>
  );
}
