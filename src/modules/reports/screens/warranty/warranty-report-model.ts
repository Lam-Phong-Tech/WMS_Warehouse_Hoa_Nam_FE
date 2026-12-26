/**
 * Phép tính của màn Báo cáo bảo hành và linh kiện. Mọi thẻ, biểu đồ và bảng
 * đều dựng từ cùng một danh sách phiếu đã lọc nên tổng luôn khớp nhau.
 */
import dayjs from "dayjs";
import {
  dayKey,
  listOf,
  n,
  text,
  type Raw,
} from "@/modules/reports/operations/report-format";
import {
  bucketIndex,
  sum,
  sumByBucket,
  type Bucket,
} from "@/modules/reports/kit/report-scale";
import { parseComponentsIssued } from "@/modules/reports/warranty-components/warranty-components-model";

export type WarrantyStage = "waiting" | "processing" | "done" | "cancelled";
/** Nhóm hạn của phiếu còn mở; phiếu đã xong hoặc đã hủy không có nhóm. */
export type DueGroup = "overdue" | "today" | "soon" | "later" | "none";
export const DUE_GROUPS: readonly DueGroup[] = [
  "overdue",
  "today",
  "soon",
  "later",
  "none",
];
/** "Còn 1 đến 3 ngày". */
export const SOON_DAYS = 3;

export type UsedPart = { code: string; name: string; qty: number };

export type WarrantyRow = {
  id: string;
  caseNo: string;
  serial: string;
  sku: string;
  skuName: string;
  /** Tên khách để hiện; đã che khi người dùng không được xem. */
  customer: string;
  /** Tên thật, dùng để đếm phiếu theo khách; rỗng là chưa rõ. */
  customerName: string;
  receivedDay: string;
  dueDay: string;
  /** Số ngày còn lại tới hạn; âm là quá hạn, null là chưa có hạn. */
  daysLeft: number | null;
  due: DueGroup | null;
  stage: WarrantyStage;
  parts: UsedPart[];
  partsQty: number;
};

const DONE = new Set(["COMPLETED", "RETURNED", "DONE", "CLOSED"]);
const WAITING = new Set(["RECEIVED", "WAITING", "PENDING", "NEW"]);

export function stageOf(status: string): WarrantyStage {
  const code = status.toUpperCase();
  if (DONE.has(code)) return "done";
  if (WAITING.has(code)) return "waiting";
  if (code === "CANCELLED") return "cancelled";
  return "processing";
}

export const isOpen = (stage: WarrantyStage) =>
  stage === "waiting" || stage === "processing";

export function dueGroupOf(daysLeft: number | null): DueGroup {
  if (daysLeft === null) return "none";
  if (daysLeft < 0) return "overdue";
  if (daysLeft === 0) return "today";
  return daysLeft <= SOON_DAYS ? "soon" : "later";
}

/** Mã linh kiện → tên, lấy từ báo cáo linh kiện đã dùng. */
export function partNamesOf(payload: Raw | undefined): Map<string, string> {
  return new Map(
    listOf(payload?.rows).map((row) => [
      text(row.sku_code, ""),
      text(row.sku_name, ""),
    ]),
  );
}

/** Tên khách thật theo mã hồ sơ; chỉ có khi người dùng được xem. */
export function customerNamesOf(cases: Raw[] | undefined): Map<string, string> {
  const names = new Map<string, string>();
  for (const row of cases ?? []) {
    const id = text(row.warranty_case_id ?? row.id, "");
    const name = text(row.customer_name, "");
    if (id && name) names.set(id, name);
  }
  return names;
}

export function buildWarrantyRows(
  payload: { rows?: unknown } | undefined,
  options: {
    today: string;
    partNames?: Map<string, string>;
    /** Tên thật theo hồ sơ; không truyền thì chỉ có tên đã che. */
    customerNames?: Map<string, string>;
    mask: (name: string) => string;
  },
): WarrantyRow[] {
  return listOf(payload?.rows).map((row, index) => {
    const id = text(row.warranty_case_id ?? row.id, String(index));
    const stage = stageOf(text(row.status, ""));
    const dueDay = dayKey(row.estimated_completion_date ?? row.due_date);
    const daysLeft =
      dueDay === "" ? null : dayjs(dueDay).diff(dayjs(options.today), "day");
    const issued = parseComponentsIssued(text(row.components_issued, ""));
    const parts: UsedPart[] = issued.entries
      .filter((entry) => entry.qty > 0)
      .map((entry) => ({
        code: entry.skuCode,
        name: options.partNames?.get(entry.skuCode) || entry.skuCode,
        qty: entry.qty,
      }));
    // Có bản ghi chỉ trả tổng số lượng, không kèm mã linh kiện.
    if (parts.length === 0 && issued.entries.length === 0 && issued.count > 0)
      parts.push({ code: "", name: "", qty: issued.count });
    const customerName = options.customerNames?.get(id) ?? "";
    return {
      id,
      caseNo: text(row.case_no ?? row.warranty_case_code, ""),
      serial: text(row.serial_number ?? row.serial_no ?? row.serial, ""),
      sku: text(row.model ?? row.sku_code, ""),
      skuName: text(row.sku_name ?? row.product_name, ""),
      customer: customerName || options.mask(text(row.customer_name, "")),
      customerName,
      receivedDay: dayKey(row.received_at ?? row.created_at),
      dueDay,
      daysLeft,
      due: isOpen(stage) ? dueGroupOf(daysLeft) : null,
      stage,
      parts,
      partsQty: sum(parts.map((part) => part.qty)),
    };
  });
}

export function filterWarrantyRows(
  rows: WarrantyRow[],
  search: string,
  due: string,
): WarrantyRow[] {
  const needle = search.trim().toLocaleLowerCase("vi");
  return rows.filter(
    (row) =>
      (due === "" || row.due === due) &&
      (needle === "" ||
        [
          row.caseNo,
          row.serial,
          row.sku,
          row.skuName,
          row.customer,
          ...row.parts.flatMap((part) => [part.code, part.name]),
        ].some((value) => value.toLocaleLowerCase("vi").includes(needle))),
  );
}

const byDue = (a: WarrantyRow, b: WarrantyRow) =>
  (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) ||
  b.caseNo.localeCompare(a.caseNo);
const byNewest = (a: WarrantyRow, b: WarrantyRow) =>
  b.receivedDay.localeCompare(a.receivedDay) ||
  b.caseNo.localeCompare(a.caseNo);

export type NamedCount = { name: string; value: number };

export function buildWarrantyProgress(rows: WarrantyRow[], buckets: Bucket[]) {
  const lane = (stage: WarrantyStage) =>
    rows.filter((row) => row.stage === stage);
  const waiting = lane("waiting").sort(byDue);
  const processing = lane("processing").sort(byDue);
  const open = [...waiting, ...processing].sort(byDue);
  const done = lane("done").sort(byNewest);
  const cancelled = lane("cancelled").sort(byNewest);
  const inGroup = (group: DueGroup, list = open) =>
    list.filter((row) => row.due === group).length;
  const customers = new Map<string, number>();
  for (const { customerName } of rows)
    customers.set(customerName, (customers.get(customerName) ?? 0) + 1);
  return {
    received: sumByBucket(
      rows,
      buckets,
      (row) => row.receivedDay,
      () => 1,
    ),
    open: open.length,
    waiting,
    processing,
    done,
    cancelled: cancelled.length,
    due: DUE_GROUPS.map((group) => ({
      group,
      count: inGroup(group),
      waiting: inGroup(group, waiting),
    })),
    processingOverdue: inGroup("overdue", processing),
    processingToday: inGroup("today", processing),
    customers: [...customers]
      .map(([name, value]): NamedCount => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "vi")),
    /** Thứ tự của bảng: phiếu mở theo hạn gần nhất, rồi phiếu đã xong. */
    list: [...open, ...done, ...cancelled],
  };
}

export type PartRow = {
  code: string;
  name: string;
  qty: number;
  cases: number;
  stock: number | null;
  topSku: string;
};

export type PartIssue = { caseId: string; day: string };

/** Phiếu xuất linh kiện đã ghi sổ, chỉ lấy hồ sơ và ngày. */
export function postedPartIssues(documents: Raw[] | undefined): PartIssue[] {
  return (documents ?? [])
    .filter((row) => text(row.status, "").toUpperCase() === "POSTED")
    .map((row) => ({
      caseId: text(row.warranty_case_id, ""),
      day: dayKey(row.posted_at ?? row.document_date),
    }))
    .filter((row) => row.caseId !== "" && row.day !== "");
}

/** Tồn hiện tại theo mã, cộng mọi kho và mọi tình trạng hàng. */
export function stockByCode(payload: Raw | undefined): Map<string, number> {
  const stock = new Map<string, number>();
  for (const row of listOf(payload?.rows)) {
    const code = text(row.product_code ?? row.sku_code, "");
    if (code)
      stock.set(
        code,
        (stock.get(code) ?? 0) + n(row.on_hand_qty ?? row.available_qty),
      );
  }
  return stock;
}

export function buildWarrantyParts(
  rows: WarrantyRow[],
  buckets: Bucket[],
  { issues, stock }: { issues?: PartIssue[]; stock?: Map<string, number> } = {},
) {
  const used = rows.filter((row) => row.partsQty > 0).sort(byNewest);
  const parts = new Map<
    string,
    { name: string; qty: number; cases: number; skus: Map<string, number> }
  >();
  const skus = new Map<string, Map<string, number>>();
  for (const row of used) {
    const bySku = skus.get(row.sku) ?? new Map<string, number>();
    skus.set(row.sku, bySku);
    for (const part of row.parts) {
      const entry = parts.get(part.code) ?? {
        name: part.name,
        qty: 0,
        cases: 0,
        skus: new Map<string, number>(),
      };
      entry.qty += part.qty;
      entry.cases += 1;
      entry.skus.set(row.sku, (entry.skus.get(row.sku) ?? 0) + part.qty);
      parts.set(part.code, entry);
      bySku.set(part.code, (bySku.get(part.code) ?? 0) + part.qty);
    }
  }
  const partRows = [...parts]
    .map(
      ([code, entry]): PartRow => ({
        code,
        name: entry.name,
        qty: entry.qty,
        cases: entry.cases,
        stock: stock && code ? (stock.get(code) ?? 0) : null,
        topSku:
          [...entry.skus].sort(
            (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
          )[0]?.[0] ?? "",
      }),
    )
    .sort((a, b) => b.qty - a.qty || a.code.localeCompare(b.code));

  return {
    used,
    total: sum(used.map((row) => row.partsQty)),
    parts: partRows,
    stockTotal: partRows.every((row) => row.stock !== null)
      ? sum(partRows.map((row) => row.stock ?? 0))
      : null,
    skus: [...skus]
      .map(([sku, byPart]) => ({
        sku,
        total: sum([...byPart.values()]),
        byPart,
      }))
      .sort((a, b) => b.total - a.total || a.sku.localeCompare(b.sku)),
    daily: issues ? issuedByDay(used, buckets, issues) : null,
  };
}

/**
 * Số linh kiện theo ngày ghi sổ phiếu xuất. Máy chủ trả số lượng theo hồ sơ
 * chứ không theo từng phiếu xuất, nên hồ sơ xuất nhiều lần rơi vào nhiều cột
 * khác nhau thì không chia được; phần đó cùng phần xuất ngoài kỳ nằm ở
 * `unplaced` để tổng vẫn khớp với bảng.
 */
function issuedByDay(
  used: WarrantyRow[],
  buckets: Bucket[],
  issues: PartIssue[],
): { values: number[]; unplaced: number } {
  const slots = new Map<string, Set<number>>();
  for (const { caseId, day } of issues) {
    const found = slots.get(caseId) ?? new Set<number>();
    found.add(bucketIndex(buckets, day));
    slots.set(caseId, found);
  }
  const values = buckets.map(() => 0);
  let unplaced = 0;
  for (const row of used) {
    const found = [...(slots.get(row.id) ?? [])];
    if (found.length === 1 && found[0] >= 0) values[found[0]] += row.partsQty;
    else unplaced += row.partsQty;
  }
  return { values, unplaced };
}
