import type { IoHistoryRow } from "@/modules/reports/io-history/io-history-api";
import {
  mapLiveRow,
  type HistoryRow,
} from "@/modules/reports/io-history/rpt08/model";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import { dayKey } from "@/modules/reports/operations/report-format";
import {
  bucketIndex,
  groupBy,
  sum,
  type Bucket,
} from "@/modules/reports/kit/report-scale";
import type { OutboundRecords } from "@/modules/reports/screens/outbound/outbound-report-api";
import { BUSINESS_TIMEZONE, parseDateTime } from "@/shared/utils/date-time";

export type HistoryKind =
  | "RECEIPT"
  | "ISSUE"
  | "COMPONENT_ISSUE"
  | "RECEIPT_REVERSAL"
  | "ISSUE_REVERSAL"
  | "REVERSAL";

/** Phiếu xuất linh kiện: sổ kho chỉ giữ id nên mã và hồ sơ phải tra thêm. */
export type ComponentIssueInfo = {
  code: string;
  caseId: string;
  caseCode: string;
  customer: string;
};

export type HistoryLine = { code: string; name: string; quantity: number };

export type HistoryDocument = {
  id: string;
  kind: HistoryKind;
  /** Rỗng khi máy chủ không trả mã chứng từ. */
  code: string;
  original: string;
  party: string;
  /** Có dấu: dương là vào kho; null khi chưa có biến động để biết dấu. */
  quantity: number | null;
  lines: HistoryLine[];
  actor: string;
  postedAt: string;
  day: string;
  movementCount: number;
  movementNo: string;
  /** Hồ sơ bảo hành của phiếu xuất linh kiện. */
  caseId: string;
  source?: IoHistoryRow;
};

export type HistoryCount = { key: string; count: number };

export type HistoryReportData = {
  list: HistoryDocument[];
  goodsIn: number[];
  goodsOut: number[];
  kinds: { kind: HistoryKind; count: number }[];
  hours: { hour: number; count: number }[];
  actors: HistoryCount[];
};

const REVERSAL_OF: Record<string, HistoryKind> = {
  INBOUND: "RECEIPT_REVERSAL",
  OUTBOUND: "ISSUE_REVERSAL",
};

/** Chiều của phiếu đảo: theo loại phiếu gốc, không có thì theo dấu số lượng. */
export function reversalKind(
  originalType: string | undefined,
  quantity: number,
): HistoryKind {
  const known = REVERSAL_OF[originalType ?? ""];
  if (known) return known;
  if (quantity > 0) return "ISSUE_REVERSAL";
  return quantity < 0 ? "RECEIPT_REVERSAL" : "REVERSAL";
}

function kindOf(
  movementType: string,
  quantity: number,
  source?: IoHistoryRow,
): HistoryKind {
  if (movementType === "REVERSAL")
    return reversalKind(source?.originalDocumentType, quantity);
  return movementType === "RECEIPT" ||
    movementType === "ISSUE" ||
    movementType === "COMPONENT_ISSUE"
    ? movementType
    : "REVERSAL";
}

function linesOf(rows: MovementTraceRow[]): HistoryLine[] {
  return [...groupBy(rows, (row) => row.productCode).values()].map((group) => ({
    code: group[0].productCode,
    name: group[0].productName,
    quantity: sum(group.map((row) => row.qtyDelta)),
  }));
}

/**
 * Danh sách chứng từ ghi sổ trong kỳ. Gốc là sổ kho, nên biểu đồ vào ra và cột
 * số lượng luôn cộng ra cùng một số; phiếu nhập, xuất, đảo chỉ bổ sung đối tác
 * và chứng từ gốc. Dòng tồn đầu kỳ không phải chứng từ nên không tính.
 */
export function historyDocuments({
  movements,
  documents,
  issues,
  outbound,
}: {
  movements: MovementTraceRow[];
  documents: IoHistoryRow[];
  issues: Map<string, ComponentIssueInfo>;
  /** Mã toa và người nhận, đọc thêm từ danh sách phiếu xuất. */
  outbound?: OutboundRecords;
}): HistoryDocument[] {
  const known = new Map(documents.map((row) => [row.id, row]));
  const partyOf = new Map(
    documents
      .filter((row) => row.type !== "REVERSAL" && row.documentNo !== "")
      .map((row) => [row.documentNo, row.party]),
  );
  const groups = groupBy(
    movements.filter((row) => row.movementType !== "OPENING"),
    (row) => row.sourceId || row.id,
  );
  return [...groups].map(([id, rows]): HistoryDocument => {
    const source = known.get(id);
    const issue = issues.get(id);
    const quantity = sum(rows.map((row) => row.qtyDelta));
    const postedAt = rows[0].occurredAt;
    const code = source?.documentNo || issue?.code || rows[0].sourceNo;
    const original =
      source?.originalDocumentNo ||
      issue?.caseCode ||
      outbound?.requestNos.get(code) ||
      "";
    const kind = kindOf(rows[0].movementType, quantity, source);
    return {
      id,
      kind,
      code,
      original,
      party:
        source && source.type !== "REVERSAL"
          ? source.party
          : (issue?.customer ??
            partyOf.get(original) ??
            outbound?.recipients.get(original) ??
            ""),
      quantity,
      lines: linesOf(rows),
      actor: rows.find((row) => row.actor !== "")?.actor || source?.actor || "",
      postedAt,
      day: dayKey(postedAt),
      movementCount: rows.length,
      movementNo: rows.length === 1 ? rows[0].movementNo : "",
      caseId: issue?.caseId ?? "",
      source,
    };
  });
}

/** Mới nhất trước. */
const byTime = (a: HistoryDocument, b: HistoryDocument) =>
  parseDateTime(b.postedAt).valueOf() - parseDateTime(a.postedAt).valueOf() ||
  b.code.localeCompare(a.code);

function counted(values: string[]): HistoryCount[] {
  return [...groupBy(values, (value) => value)]
    .map(([key, group]) => ({ key, count: group.length }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "vi"));
}

const hourOf = (value: string) =>
  parseDateTime(value, BUSINESS_TIMEZONE).hour();

/** Mọi giờ từ giờ sớm nhất tới muộn nhất; giờ không có chứng từ vẫn hiện 0. */
export function hourCounts(
  documents: HistoryDocument[],
): { hour: number; count: number }[] {
  const hours = documents
    .map((row) => hourOf(row.postedAt))
    .filter((hour) => Number.isFinite(hour));
  const first = hours.length > 0 ? Math.min(...hours) : 8;
  const last = hours.length > 0 ? Math.max(...hours) : 17;
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    hour: first + index,
    count: hours.filter((hour) => hour === first + index).length,
  }));
}

export function buildHistoryReport({
  buckets,
  ...sources
}: Parameters<typeof historyDocuments>[0] & {
  buckets: Bucket[];
}): HistoryReportData {
  const list = historyDocuments(sources).sort(byTime);
  const goodsIn = buckets.map(() => 0);
  const goodsOut = buckets.map(() => 0);
  for (const row of list) {
    const index = bucketIndex(buckets, row.day);
    if (index < 0 || !row.quantity) continue;
    if (row.quantity > 0) goodsIn[index] += row.quantity;
    else goodsOut[index] -= row.quantity;
  }
  return {
    list,
    goodsIn,
    goodsOut,
    kinds: counted(list.map((row) => row.kind)).map(({ key, count }) => ({
      kind: key as HistoryKind,
      count,
    })),
    hours: hourCounts(list),
    actors: counted(list.map((row) => row.actor)),
  };
}

export type HistoryFilter = { search: string; kind: string; actor: string };

const NO_ACTOR = "none";

/** Giá trị của ô lọc người thực hiện; người chưa rõ vẫn lọc được. */
export const actorKey = (actor: string) => actor || NO_ACTOR;

export function filterHistory(
  list: HistoryDocument[],
  { search, kind, actor }: HistoryFilter,
): HistoryDocument[] {
  const needle = search.trim().toLocaleLowerCase("vi");
  return list.filter(
    (row) =>
      (kind === "" || row.kind === kind) &&
      (actor === "" || actorKey(row.actor) === actor) &&
      (needle === "" ||
        [
          row.code,
          row.original,
          row.party,
          ...row.lines.flatMap((line) => [line.code, line.name]),
        ].some((value) => value.toLocaleLowerCase("vi").includes(needle))),
  );
}

/**
 * Dòng cho ngăn kéo chi tiết phiếu. Phiếu lập trước kỳ nhưng ghi sổ trong kỳ
 * không có trong lịch sử phiếu, nên dựng từ sổ kho.
 */
export function toDrawerRow(row: HistoryDocument): HistoryRow | null {
  const type =
    row.kind === "RECEIPT"
      ? "INBOUND"
      : row.kind === "ISSUE"
        ? "OUTBOUND"
        : "REVERSAL";
  const source: IoHistoryRow = row.source ?? {
    id: row.id,
    documentNo: row.code,
    type,
    status: "POSTED",
    createdAt: "",
    postedAt: row.postedAt,
    qty: row.quantity,
    actor: row.actor,
    department: "",
    party: row.party,
    movementCount: row.movementCount,
    movementNo: row.movementNo,
    originalDocumentNo: type === "REVERSAL" ? row.original : "",
    originalDocumentType:
      row.kind === "RECEIPT_REVERSAL"
        ? "INBOUND"
        : row.kind === "ISSUE_REVERSAL"
          ? "OUTBOUND"
          : undefined,
    skuLines: row.lines.map((line) => `${line.code} · ${line.name}`),
    lines: row.lines.map((line) => ({
      code: line.code,
      name: line.name,
      qty: Math.abs(line.quantity),
    })),
  };
  return mapLiveRow(source);
}
