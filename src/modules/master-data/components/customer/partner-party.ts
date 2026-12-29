/**
 * Danh mục Khách hàng và Nhà cung cấp dùng chung danh sách, form và các hộp MISA trong thư mục
 * này. Chỗ khác nhau (API, quyền, mã màn hình, giới hạn ô) khai ở đây; chữ nằm ở `customer-copy`.
 * Không có Provider thì là Khách hàng.
 */
import { createContext, useContext } from "react";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import {
  createCustomer,
  getCustomer,
  getCustomerFormOptions,
  getCustomerMisaStatus,
  importMisaPartners,
  listCustomers,
  listUnlinkedPartners,
  listUnlinkedPicks,
  saveCustomerLinks,
  searchMisaPartners,
  syncCustomersFromMisa,
  updateCustomer,
} from "@/modules/master-data/services/customer.service";
import type { PartnerApi } from "@/modules/master-data/services/partner-profile.service";
import { supplierApi } from "@/modules/master-data/services/supplier-profile.service";

export type PartnerRole = "customer" | "supplier";

export interface PartnerParty {
  role: PartnerRole;
  api: PartnerApi;
  /** Cờ của vai còn lại: ô "Là nhà cung cấp" hoặc "Là khách hàng". */
  otherFlag: "is_vendor" | "is_customer";
  permissions: { view: string; create: string; edit: string };
  screens: { list: string; form: string };
  codeMax: number;
  noteMax: number;
  /** Đã liên kết thì mã WMS phải là mã trên MISA. */
  codeFollowsMisa: boolean;
  /** Có thị trường, khu vực (báo cáo xuất theo khách hàng). */
  hasMarket: boolean;
}

export const CUSTOMER_PARTY: PartnerParty = {
  role: "customer",
  api: {
    list: listCustomers,
    get: getCustomer,
    formOptions: getCustomerFormOptions,
    create: createCustomer,
    update: updateCustomer,
    saveLinks: saveCustomerLinks,
    misaStatus: getCustomerMisaStatus,
    misaSync: syncCustomersFromMisa,
    misaPartners: searchMisaPartners,
    unlinked: listUnlinkedPartners,
    unlinkedPicks: listUnlinkedPicks,
    misaImport: importMisaPartners,
  },
  otherFlag: "is_vendor",
  permissions: {
    view: P.AGENCY_VIEW,
    create: P.AGENCY_MANAGE,
    edit: P.AGENCY_MANAGE,
  },
  screens: { list: "AGY-01", form: "AGY-02" },
  codeMax: 50,
  noteMax: 1000,
  codeFollowsMisa: true,
  hasMarket: true,
};

export const SUPPLIER_PARTY: PartnerParty = {
  role: "supplier",
  api: supplierApi,
  otherFlag: "is_customer",
  permissions: {
    view: P.SUPPLIER_VIEW,
    create: P.SUPPLIER_CREATE,
    edit: P.SUPPLIER_UPDATE,
  },
  screens: { list: "NCC-01", form: "NCC-02" },
  codeMax: 32,
  noteMax: 500,
  codeFollowsMisa: false,
  hasMarket: false,
};

export const PartnerPartyContext = createContext<PartnerParty>(CUSTOMER_PARTY);
export const usePartnerParty = () => useContext(PartnerPartyContext);
