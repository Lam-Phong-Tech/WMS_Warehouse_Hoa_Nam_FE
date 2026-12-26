import type { PhysicalCodeTraceResult } from "@/modules/inventory/services/inventoryService";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import {
  dayKey,
  listOf,
  n,
  text,
  type Raw,
} from "@/modules/reports/operations/report-format";
import {
  bucketIndex,
  groupBy,
  sum,
  type Bucket,
} from "@/modules/reports/kit/report-scale";
import type { Tone } from "@/modules/reports/kit/report-values";
import { parseDateTime } from "@/shared/utils/date-time";
import { reversalKind, type HistoryKind } from "./history-report-model";

/** Thứ đang xem hành trình: một serial, một thùng hoặc cả một mã hàng. */
export type Subject = { by: "serial" | "sku"; code: string };

export type EventKind =
  | HistoryKind
  | "OPENING"
  | "WARRANTY_RECEIVED"
  | "WARRANTY_RETURNED";

/** Tình trạng suy từ lần biến động cuối của serial. */
export type ItemState =
  | "IN_STOCK"
  | "ISSUED"
  | "REMOVED"
  | "DEFECTIVE"
  | "QUARANTINE";

export const ITEM_STATE_TONE: Record<ItemState, Tone> = {
  IN_STOCK: "ok",
  ISSUED: "idle",
  REMOVED: "idle",
  DEFECTIVE: "warn",
  QUARANTINE: "warn",
};

export type ItemRow = {
  key: string;
  /** Rỗng khi biến động ghi theo dòng phiếu, không theo từng serial. */
  serial: string;
  productCode: string;
  productName: string;
  last: MovementTraceRow;
  kind: EventKind;
  /** Chỉ có với dòng serial. */
  state: ItemState | null;
  movements: MovementTraceRow[];
};

export type JourneyStep = {
  key: string;
  kind: EventKind;
  at: string;
  code: string;
  /** Có dấu; null với sự kiện không đổi tồn. */
  quantity: number | null;
  actor: string;
  party: string;
  original: string;
  /** Dòng sổ để mở ngăn kéo bằng chứng. */
  movement?: MovementTraceRow;
};

const time = (value: string) => parseDateTime(value).valueOf() || 0;

export function eventKind(movementType: string, quantity: number): EventKind {
  if (movementType === "REVERSAL") return reversalKind(undefined, quantity);
  return movementType === "OPENING" ||
    movementType === "RECEIPT" ||
    movementType === "ISSUE" ||
    movementType === "COMPONENT_ISSUE"
    ? movementType
    : "REVERSAL";
}

export function itemState(row: MovementTraceRow): ItemState {
  if (row.qtyDelta < 0)
    return row.movementType === "REVERSAL" ? "REMOVED" : "ISSUED";
  if (row.stockStatus === "DEFECTIVE") return "DEFECTIVE";
  return row.stockStatus === "QUARANTINE" ? "QUARANTINE" : "IN_STOCK";
}

const newestFirst = (a: MovementTraceRow, b: MovementTraceRow) =>
  time(b.occurredAt) - time(a.occurredAt) ||
  b.movementNo.localeCompare(a.movementNo);

/** Mỗi serial một dòng; biến động không gắn serial thì gom theo mã hàng. */
export function itemRows(rows: MovementTraceRow[]): ItemRow[] {
  const groups = groupBy(rows, (row) =>
    row.physicalCode !== ""
      ? `serial|${row.physicalCode}`
      : `sku|${row.productCode}`,
  );
  return [...groups]
    .map(([key, group]): ItemRow => {
      const movements = [...group].sort(newestFirst);
      const last = movements[0];
      return {
        key,
        serial: last.physicalCode,
        productCode: last.productCode,
        productName: last.productName,
        last,
        kind: eventKind(last.movementType, last.qtyDelta),
        state: last.physicalCode !== "" ? itemState(last) : null,
        movements,
      };
    })
    .sort((a, b) => newestFirst(a.last, b.last));
}

export function filterItems(rows: ItemRow[], search: string): ItemRow[] {
  const needle = search.trim().toLocaleLowerCase("vi");
  if (needle === "") return rows;
  return rows.filter((row) =>
    [
      row.serial,
      row.productCode,
      row.productName,
      ...row.movements.map((movement) => movement.sourceNo),
    ].some((value) => value.toLocaleLowerCase("vi").includes(needle)),
  );
}

export const subjectOf = (row: ItemRow): Subject =>
  row.serial !== ""
    ? { by: "serial", code: row.serial }
    : { by: "sku", code: row.productCode };

export type DocumentInfo = { party: string; original: string };

/** Hành trình theo sổ trong kỳ: một chứng từ một bước, cũ nhất trước. */
export function periodSteps(
  rows: MovementTraceRow[],
  documents: Map<string, DocumentInfo>,
): JourneyStep[] {
  return [...groupBy(rows, (row) => row.sourceId || row.id)]
    .map(([id, group]): JourneyStep => {
      const quantity = sum(group.map((row) => row.qtyDelta));
      const first = group[0];
      const document = documents.get(first.sourceId);
      return {
        key: id,
        kind: eventKind(first.movementType, quantity),
        at: first.occurredAt,
        code: first.sourceNo,
        quantity,
        actor: first.actor,
        party: document?.party ?? "",
        original: document?.original ?? "",
        movement: first,
      };
    })
    .sort((a, b) => time(a.at) - time(b.at));
}

export type SerialJourney = {
  /** ITEM, CONTAINER, SKU hoặc rỗng khi mã chưa gắn với hàng nào. */
  type: string;
  productCode: string;
  productName: string;
  /** Trạng thái máy chủ đang giữ cho serial. */
  status: string;
  steps: JourneyStep[];
  /** Có lần nhập (hoặc tồn đầu kỳ) mở đầu hành trình. */
  complete: boolean;
};

/**
 * Hành trình của một mã vật lý, không giới hạn theo kỳ: biến động kho nối với
 * các lần bảo hành. Biến động nằm trong kỳ được bổ sung chứng từ và người ghi
 * từ sổ truy vết, vì tra cứu theo mã không trả hai thứ đó cho phiếu đảo.
 */
export function serialJourney(
  trace: PhysicalCodeTraceResult,
  ledger: MovementTraceRow[],
  documents: Map<string, DocumentInfo>,
): SerialJourney {
  const object = (trace.resolved_object ?? {}) as Raw;
  const known = new Map(ledger.map((row) => [row.id, row]));
  const raw = listOf(trace.movements);
  const movements = raw.map((row): JourneyStep => {
    const id = text(row.id, "");
    const movement = known.get(id);
    const quantity = n(row.qty_delta);
    const document = documents.get(movement?.sourceId ?? "");
    return {
      key: id,
      kind: eventKind(text(row.movement_type, ""), quantity),
      at: text(row.occurred_at ?? row.created_at, ""),
      code: text(row.doc_no, "") || (movement?.sourceNo ?? ""),
      quantity,
      actor: movement?.actor ?? "",
      party: document?.party ?? "",
      original: document?.original ?? "",
      movement,
    };
  });
  const warranty = listOf(trace.warranty_history).flatMap((row) =>
    (
      [
        ["WARRANTY_RECEIVED", row.received_at],
        ["WARRANTY_RETURNED", row.returned_at],
      ] as const
    )
      .filter(([, at]) => text(at, "") !== "")
      .map(
        ([kind, at]): JourneyStep => ({
          key: `${text(row.warranty_case_id, "")}-${kind}`,
          kind,
          at: text(at, ""),
          code: text(row.warranty_case_code, ""),
          quantity: null,
          actor: "",
          party: "",
          original: "",
        }),
      ),
  );
  const steps = [...movements, ...warranty].sort(
    (a, b) => time(a.at) - time(b.at),
  );
  return {
    type: text(trace.resolved_type, ""),
    productCode: text(object.sku_code ?? raw[0]?.product_code, ""),
    productName: text(object.sku_name ?? raw[0]?.product_name, ""),
    status: text(object.status, ""),
    steps,
    complete: steps[0]?.kind === "RECEIPT" || steps[0]?.kind === "OPENING",
  };
}

export type SkuFlow = {
  goodsIn: number[];
  goodsOut: number[];
  /** Tồn cuối mỗi cột; null khi không biết tồn đầu kỳ. */
  stock: number[] | null;
};

/** Vào, ra và tồn cuối mỗi cột của một mã hàng. */
export function skuFlow(
  rows: MovementTraceRow[],
  productCode: string,
  buckets: Bucket[],
  opening: number | null,
): SkuFlow {
  const goodsIn = buckets.map(() => 0);
  const goodsOut = buckets.map(() => 0);
  const net = buckets.map(() => 0);
  for (const row of rows) {
    if (row.productCode !== productCode) continue;
    const index = bucketIndex(buckets, dayKey(row.occurredAt));
    if (index < 0) continue;
    net[index] += row.qtyDelta;
    if (row.movementType === "OPENING") continue;
    if (row.qtyDelta > 0) goodsIn[index] += row.qtyDelta;
    else goodsOut[index] -= row.qtyDelta;
  }
  let running = opening ?? 0;
  return {
    goodsIn,
    goodsOut,
    stock: opening === null ? null : net.map((value) => (running += value)),
  };
}

/** Tồn đầu kỳ theo mã hàng, cộng mọi kho và tình trạng. */
export function openingBySku(report: Raw | undefined): Map<string, number> {
  const totals = new Map<string, number>();
  for (const line of listOf(report?.lines)) {
    const code = text(line.product_code, "");
    totals.set(code, (totals.get(code) ?? 0) + n(line.opening));
  }
  return totals;
}
