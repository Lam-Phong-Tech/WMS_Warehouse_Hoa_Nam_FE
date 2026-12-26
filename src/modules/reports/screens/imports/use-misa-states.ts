import { useQueries } from "@tanstack/react-query";
import { useCanAny } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { CACHE_POLICIES } from "@/shared/cache/cache-policy";
import {
  getItemCategoryMisaStatus,
  getUnitMisaStatus,
} from "@/modules/master-data/services/catalog-master.service";
import { getCustomerMisaStatus } from "@/modules/master-data/services/customer.service";
import { getSkuMisaStatus } from "@/modules/master-data/services/sku-misa.service";
import { misaStates, type MisaCatalog } from "./imports-report-model";

const LOADERS = {
  products: getSkuMisaStatus,
  customers: getCustomerMisaStatus,
  units: getUnitMisaStatus,
  categories: getItemCategoryMisaStatus,
};

/**
 * Lần đồng bộ MISA gần nhất của các danh mục mà người dùng được xem. Đây là
 * trạng thái hiện tại, máy chủ không giữ lịch sử từng lần.
 */
export function useMisaStates() {
  const catalog = useCanAny([WMS_PERMISSION_CATALOG.CATALOG_VIEW]);
  const allowed: Record<MisaCatalog, boolean> = {
    products: useCanAny([WMS_PERMISSION_CATALOG.SKU_VIEW]),
    customers: useCanAny([WMS_PERMISSION_CATALOG.AGENCY_VIEW]),
    units: catalog,
    categories: catalog,
  };
  const catalogs = (Object.keys(LOADERS) as MisaCatalog[]).filter(
    (key) => allowed[key],
  );
  const results = useQueries({
    queries: catalogs.map((key) => ({
      queryKey: ["rpt-04", "misa-latest", key],
      queryFn: async () => misaStates(key, (await LOADERS[key]()).connections),
      staleTime: CACHE_POLICIES.report.staleTime,
    })),
  });
  return {
    allowed: catalogs.length > 0,
    loading: results.some((result) => result.isLoading),
    failed: results.some((result) => result.isError),
    states: results.flatMap((result) => result.data ?? []),
  };
}
