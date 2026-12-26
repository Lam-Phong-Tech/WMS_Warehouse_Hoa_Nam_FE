import { API_ENDPOINTS } from "@/shared/api/endpoints";
import {
  at,
  iso,
  linesOf,
  OUTBOUND,
  pageOf,
  SKU,
  type MockApi,
  type SampleDocument,
} from "./sample";

type Row = Record<string, unknown>;

/** Mỗi ngày: lượt thành công, trong đó in lại; lượt lỗi; nhãn chưa in được. */
const DAYS = [
  ["20/12", 23, 1, 0, 0],
  ["21/12", 15, 1, 1, 0],
  ["22/12", 24, 2, 1, 0],
  ["23/12", 37, 3, 1, 0],
  ["24/12", 34, 3, 1, 1],
  ["25/12", 42, 3, 1, 0],
  ["26/12", 26, 2, 2, 2],
] as const;

const REPRINTS = [
  ...Array<string>(8).fill("Nhãn rách, mờ"),
  ...Array<string>(4).fill("Dán sai vị trí"),
  ...Array<string>(3).fill("Kẹt giấy"),
];
/** Lý do lỗi theo thứ tự thời gian và máy in gặp lỗi. */
const FAILURES = [
  ["PAPER_JAM", "pr-1"],
  ["PAPER_JAM", "pr-2"],
  ["OUT_OF_PAPER", "pr-2"],
  ["PAPER_JAM", "pr-2"],
  ["PRINTER_OFFLINE", "pr-3"],
  ["PRINTER_OFFLINE", "pr-2"],
  ["OUT_OF_PAPER", "pr-2"],
];
const PRINTERS = [
  { id: "pr-1", printer_code: "Bàn đóng gói A", printer_name: "Máy in 1" },
  { id: "pr-2", printer_code: "Bàn đóng gói B", printer_name: "Máy in 2" },
  { id: "pr-3", printer_code: "Khu bảo hành", printer_name: "Máy in 3" },
];
const SUCCESSFUL = [
  ...Array<string>(112).fill("pr-1"),
  ...Array<string>(71).fill("pr-2"),
  ...Array<string>(18).fill("pr-3"),
];

const labels: Row[] = [];
const events: Row[] = [];
let successes = 0;
let reprints = 0;
let failures = 0;

const clock = (index: number) => {
  const minutes = 8 * 60 + index * 9;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};
const event = (labelId: string, day: string, slot: number, extra: Row) =>
  events.push({
    id: `ev-${events.length + 1}`,
    label_snapshot_id: labelId,
    requested_at: at(day, clock(slot)),
    created_by: slot % 3 === 0 ? "u-2" : "u-1",
    event_type: "PRINT",
    ...extra,
  });
const success = (labelId: string, day: string, slot: number, extra: Row = {}) =>
  event(labelId, day, slot, {
    status: "PRINTED",
    // 73 và 201 nguyên tố cùng nhau nên mỗi suất máy in được dùng đúng một lần.
    printer_config_id: SUCCESSFUL[(successes++ * 73) % 201],
    ...extra,
  });
const failure = (labelId: string, day: string, slot: number) => {
  const [code, printer] = FAILURES[failures++];
  event(labelId, day, slot, {
    status: "FAILED",
    error_code: code,
    printer_config_id: printer,
  });
};

for (const [day, printed, again, broken, unprinted] of DAYS) {
  const documents: SampleDocument[] = OUTBOUND.filter(
    (row) => row.day === day && row.status !== "CANCELLED",
  );
  const count = printed - again + unprinted;
  let slot = 0;
  let retried = broken - unprinted;
  for (let index = 0; index < count; index++) {
    const document = documents[index % documents.length];
    const lines = linesOf(document.lines);
    const [sku] = lines[index % lines.length];
    const number = String(labels.length + 1).padStart(4, "0");
    const id = `label-${number}`;
    const waiting = index >= count - unprinted;
    labels.push({
      id,
      label_code: `NDG-${day.replace("/", "")}-${number}`,
      outbound_document_id: document.no.toLowerCase(),
      outbound_no: document.no,
      outbound_date: iso(day),
      recipient: document.partner,
      status: waiting ? "PRINT_FAILED" : "PRINTED",
      created_at: at(day, clock(slot)),
      item_count: 1,
      sku_count: index % 9 === 4 ? 2 : 1,
      sku_summary:
        index % 9 === 4
          ? `${SKU[sku][0]} x1, ${SKU.PIN[0]} x2`
          : `${SKU[sku][0]} x1`,
      applied: !waiting,
    });
    if (waiting || retried > 0) failure(id, day, slot++);
    if (waiting) continue;
    if (retried > 0) retried--;
    success(id, day, slot++);
    if (index >= count - unprinted - again)
      success(id, day, slot++, {
        event_type: "REPRINT",
        reason: REPRINTS[(reprints++ * 7) % 15],
      });
  }
}
for (const label of labels)
  label.total_attempts = events.filter(
    (row) => row.label_snapshot_id === label.id,
  ).length;

const snapshots = Object.fromEntries(
  labels.map((label) => [
    API_ENDPOINTS.LABEL_SNAPSHOT.replace(":id", String(label.id)),
    () => ({
      ...label,
      version: 1,
      label_payload: {
        label_code: label.label_code,
        outbound_no: label.outbound_no,
        recipient_name: label.recipient,
        items: [
          {
            sku_code: String(label.sku_summary).split(" x")[0],
            sku_name: "Máy khoan/vặn vít pin",
            quantity: 1,
            unit: "Cái",
          },
        ],
      },
      print_events: events.filter((row) => row.label_snapshot_id === label.id),
    }),
  ]),
);

export const labelsApi: MockApi = {
  get: {
    [API_ENDPOINTS.REPORTS_LABEL_LOG]: (params) => ({
      rows: labels.filter((row) => {
        const day = String(row.created_at).slice(0, 10);
        return (
          day >= String(params.from_date ?? "") &&
          day <= String(params.to_date ?? "9999")
        );
      }),
    }),
    ...snapshots,
  },
  page: {
    [API_ENDPOINTS.LABEL_PRINT_EVENTS]: () => pageOf(events),
    [API_ENDPOINTS.PRINTER_CONFIGS]: () => pageOf(PRINTERS),
    [API_ENDPOINTS.USERS]: () =>
      pageOf([
        { user_id: "u-1", display_name: "Thủ kho 1" },
        { user_id: "u-2", display_name: "Nhân viên kho 2" },
      ]),
  },
};
