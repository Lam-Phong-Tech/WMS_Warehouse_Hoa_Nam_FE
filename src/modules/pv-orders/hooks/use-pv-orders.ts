import { useMemo } from "react";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  addPvOrderNote,
  cancelPvOrder,
  createPvPickupPoint,
  getPvCustomer,
  getPvFulfillmentSettings,
  getPvOrder,
  getPvQuoteRequest,
  getPvQuoteSummary,
  listPvCustomers,
  listPvOrders,
  listPvPickupPoints,
  listPvQuoteRequests,
  quotePvOrderPrices,
  savePvFulfillmentSettings,
  transitionPvOrder,
  updatePvPickupPoint,
  updatePvQuoteRequest,
} from "@/modules/pv-orders/services/pv-orders.service";
import type {
  PvCancelReason,
  PvFulfillmentSettings,
  PvOrderFilters,
  PvOrderStatus,
  PvPickupPointPayload,
  PvQuoteStatus,
} from "@/modules/pv-orders/types/pv-orders.types";

export const pvOrderKeys = {
  all: ["pv-orders"] as const,
  orders: (filters: PvOrderFilters) =>
    [...pvOrderKeys.all, "orders", filters] as const,
  order: (id: string) => [...pvOrderKeys.all, "order", id] as const,
  customers: (params: object) =>
    [...pvOrderKeys.all, "customers", params] as const,
  customer: (id: string) => [...pvOrderKeys.all, "customer", id] as const,
  quotes: (params: object) => [...pvOrderKeys.all, "quotes", params] as const,
  quote: (id: string) => [...pvOrderKeys.all, "quote", id] as const,
  quoteSummary: () => [...pvOrderKeys.all, "quote-summary"] as const,
  pickupPoints: () => [...pvOrderKeys.all, "pickup-points"] as const,
  settings: () => [...pvOrderKeys.all, "settings"] as const,
};

/** Đơn mới đến bất kỳ lúc nào — làm mới định kỳ để nhân viên thấy ngay. */
const LIVE_REFRESH_MS = 60_000;

export function usePvOrders(filters: PvOrderFilters) {
  return useQuery({
    queryKey: pvOrderKeys.orders(filters),
    queryFn: () => listPvOrders(filters),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE_REFRESH_MS,
  });
}

export function usePvOrder(id: string | null) {
  return useQuery({
    queryKey: pvOrderKeys.order(id ?? ""),
    queryFn: () => getPvOrder(id as string),
    enabled: Boolean(id),
  });
}

function useInvalidateOrders() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: pvOrderKeys.all });
}

export function useTransitionPvOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: {
      id: string;
      version: number;
      toStatus: PvOrderStatus;
      note?: string;
    }) =>
      transitionPvOrder(input.id, input.version, input.toStatus, input.note),
    onSuccess: invalidate,
  });
}

export function useCancelPvOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: {
      id: string;
      version: number;
      reason: PvCancelReason;
      note?: string;
    }) => cancelPvOrder(input.id, input.version, input.reason, input.note),
    onSuccess: invalidate,
  });
}

export function useAddPvOrderNote() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: { id: string; note: string }) =>
      addPvOrderNote(input.id, input.note),
    onSuccess: invalidate,
  });
}

export function useQuotePvOrderPrices() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: {
      id: string;
      version: number;
      items: { id: string; unit_price: number }[];
    }) => quotePvOrderPrices(input.id, input.version, input.items),
    onSuccess: invalidate,
  });
}

export function usePvCustomers(params: {
  q?: string;
  province_code?: string;
  page?: number;
  per_page?: number;
}) {
  return useQuery({
    queryKey: pvOrderKeys.customers(params),
    queryFn: () => listPvCustomers(params),
    placeholderData: keepPreviousData,
  });
}

export function usePvCustomer(id: string | null) {
  return useQuery({
    queryKey: pvOrderKeys.customer(id ?? ""),
    queryFn: () => getPvCustomer(id as string),
    enabled: Boolean(id),
  });
}

export function usePvQuoteRequests(params: {
  q?: string;
  status?: PvQuoteStatus | "";
  page?: number;
  per_page?: number;
}) {
  return useQuery({
    queryKey: pvOrderKeys.quotes(params),
    queryFn: () => listPvQuoteRequests(params),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE_REFRESH_MS,
  });
}

export function usePvQuoteRequest(id: string) {
  return useQuery({
    queryKey: pvOrderKeys.quote(id),
    queryFn: () => getPvQuoteRequest(id),
  });
}

export function usePvQuoteSummary() {
  return useQuery({
    queryKey: pvOrderKeys.quoteSummary(),
    queryFn: getPvQuoteSummary,
    refetchInterval: LIVE_REFRESH_MS,
  });
}

export function useUpdatePvQuoteRequest() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: {
      id: string;
      version: number;
      payload: Parameters<typeof updatePvQuoteRequest>[2];
    }) => updatePvQuoteRequest(input.id, input.version, input.payload),
    onSuccess: invalidate,
  });
}

export function usePvPickupPoints(enabled = true) {
  return useQuery({
    queryKey: pvOrderKeys.pickupPoints(),
    queryFn: listPvPickupPoints,
    enabled,
  });
}

export function useSavePvPickupPoint() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: {
      id?: string;
      version?: number;
      payload: PvPickupPointPayload;
    }) =>
      input.id
        ? updatePvPickupPoint(input.id, input.version ?? -1, input.payload)
        : createPvPickupPoint(input.payload),
    onSuccess: invalidate,
  });
}

export function usePvFulfillmentSettings() {
  return useQuery({
    queryKey: pvOrderKeys.settings(),
    queryFn: getPvFulfillmentSettings,
  });
}

export function useSavePvFulfillmentSettings() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: {
      version: number;
      settings: Partial<PvFulfillmentSettings>;
    }) => savePvFulfillmentSettings(input.version, input.settings),
    onSuccess: invalidate,
  });
}

/** Kho cho ô chọn. */
export function useWarehouseOptions() {
  const query = useWarehouseDirectory();
  return useMemo(
    () =>
      (query.data ?? []).map((row) => ({
        value: String(row.id ?? ""),
        label: String(row.name ?? row.code ?? row.id ?? ""),
      })),
    [query.data],
  );
}
