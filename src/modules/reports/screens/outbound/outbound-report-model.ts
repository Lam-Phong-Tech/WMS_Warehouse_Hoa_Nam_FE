/**
 * Số liệu của Báo cáo xuất kho.
 *
 *  · Hàng đã xuất và hàng hoàn trả đọc từ sổ kho (`ISSUE`, `REVERSAL`).
 *  · Hàng toa yêu cầu, đã quét đọc từ dòng của phiếu xuất trong kỳ, nên phủ cả
 *    toa nhập Excel lẫn toa tạo tay.
 *  · Mức khớp từng dòng toa và dòng lỗi đọc từ `/reports/import-match`.
 *
 * Linh kiện xuất cho bảo hành nằm ở báo cáo Bảo hành và Tồn kho, không tính ở
 * đây.
 */
import type {
  FlowDocument,
  InventoryFlowSnapshot,
  LedgerMovement,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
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
  sumByBucket,
  type Bucket,
} from "@/modules/reports/kit/report-scale";

export type Issue = {
  day: string;
  documentNo: string;
  recipient: string;
  creator: string;
  sku: string;
  quantity: number;
};

export type Return = {
  documentNo: string;
  originalNo: string;
  recipient: string;
  sku: string;
  quantity: number;
};

export type OutboundGroup = {
  key: string;
  documents: number;
  posted: number;
  returned: number;
  net: number;
};

export type OutboundDocumentRow = {
  document: FlowDocument;
  requestNo: string;
  day: string;
  quantity: number;
};

export type OpenRequest = {
  key: string;
  requestNo: string;
  partner: string;
  day: string;
  expected: number;
  scanned: number;
  /** Phiếu xuất để mở; trống khi toa chưa có phiếu. */
  documentId: string;
};

export type MatchState = "matched" | "scanning" | "waiting" | "error";

export type MatchLine = {
  key: string;
  requestNo: string;
  sku: string;
  required: number;
  scanned: number;
  state: MatchState;
  message: string;
  outboundNo: string;
  fileName: string;
  rowNo: string;
  uploadedAt: string;
  uploadedBy: string;
  /** Dòng hợp lệ nhưng cả tệp bị từ chối nên không sinh phiếu. */
  rejected: boolean;
};

const OPEN_STATUSES = new Set(["DRAFT", "SCANNING"]);
const FAILED = new Set(["ERROR", "INVALID"]);

const documentsByNo = (snapshot: InventoryFlowSnapshot) =>
  new Map(snapshot.documents.map((row) => [row.document_no, row]));

function issuesOf(snapshot: InventoryFlowSnapshot): Issue[] {
  const documents = documentsByNo(snapshot);
  return snapshot.ledger
    .filter((row) => row.movement_type === "ISSUE")
    .map((row) => {
      const document = documents.get(row.source_document_no);
      return {
        day: dayKey(row.posted_at),
        documentNo: row.source_document_no,
        recipient: document?.counterpart ?? "",
        creator: document?.created_by_name ?? "",
        sku: row.sku_code,
        quantity: -row.qty_delta,
      };
    });
}

/**
 * Phiếu đảo có số dương là hàng quay lại kho, nhưng có thể là hàng đã bán hoặc
 * linh kiện bảo hành. Ưu tiên giao dịch gốc; gốc nằm ngoài kỳ thì dựa vào phiếu
 * gốc, rồi tới cột hoàn trả đã tách sẵn theo mã hàng của báo cáo tồn.
 */
function isIssueReturn(
  row: LedgerMovement,
  typeById: Map<string, string>,
  original: FlowDocument | undefined,
  returnedSkus: Set<string>,
): boolean {
  if (row.movement_type !== "REVERSAL" || row.qty_delta <= 0) return false;
  const origin = typeById.get(row.reversal_of_movement_id);
  if (origin !== undefined) return origin === "ISSUE";
  if (original !== undefined) return original.doc_type === "OUTBOUND";
  return returnedSkus.has(row.sku_code);
}

function returnsOf(
  snapshot: InventoryFlowSnapshot,
  recipients: ReadonlyMap<string, string>,
): Return[] {
  const documents = documentsByNo(snapshot);
  const typeById = new Map(
    snapshot.ledger.map((row) => [row.movement_id, row.movement_type]),
  );
  const returnedSkus = new Set(
    snapshot.rows
      .filter((row) => row.issue_reversal > 0)
      .map((row) => row.sku_code),
  );
  return snapshot.ledger.flatMap((row) => {
    const originalNo = documents.get(row.source_document_no)?.counterpart ?? "";
    const original = documents.get(originalNo);
    if (!isIssueReturn(row, typeById, original, returnedSkus)) return [];
    return [
      {
        documentNo: row.source_document_no,
        originalNo,
        recipient: original?.counterpart ?? recipients.get(originalNo) ?? "",
        sku: row.sku_code,
        quantity: row.qty_delta,
      },
    ];
  });
}

/** Mã phiếu xuất gốc của hàng hoàn trả mà kỳ này không có phiếu. */
export function missingOriginals(snapshot: InventoryFlowSnapshot): string[] {
  const documents = documentsByNo(snapshot);
  return [
    ...new Set(
      returnsOf(snapshot, new Map())
        .map((row) => row.originalNo)
        .filter((no) => no !== "" && !documents.has(no)),
    ),
  ];
}

function groupsOf(
  issues: Issue[],
  returns: Return[],
  keyOf: (row: Issue) => string,
  returnedKeyOf: (row: Return) => string,
): OutboundGroup[] {
  const issued = groupBy(issues, keyOf);
  const back = groupBy(returns, returnedKeyOf);
  return [...new Set([...issued.keys(), ...back.keys()])]
    .map((key) => {
      const rows = issued.get(key) ?? [];
      const posted = sum(rows.map((row) => row.quantity));
      const returned = sum((back.get(key) ?? []).map((row) => row.quantity));
      return {
        key,
        documents: new Set(rows.map((row) => row.documentNo)).size,
        posted,
        returned,
        net: posted - returned,
      };
    })
    .sort((a, b) => b.net - a.net || a.key.localeCompare(b.key, "vi"));
}

const lineSum = (
  document: FlowDocument,
  field: "expected" | "scanned" | "posted",
) => sum((document.reportLines ?? []).map((line) => line[field]));

export function buildOutboundReport({
  current,
  previous,
  buckets,
  previousBuckets,
  requestNos,
  recipients,
  matches,
}: {
  current: InventoryFlowSnapshot;
  previous: InventoryFlowSnapshot;
  buckets: Bucket[];
  previousBuckets: Bucket[];
  /** Mã phiếu xuất → mã toa. */
  requestNos: ReadonlyMap<string, string>;
  /** Mã phiếu xuất ngoài kỳ → người nhận, cho hàng hoàn trả. */
  recipients: ReadonlyMap<string, string>;
  matches: MatchLine[];
}) {
  const issues = issuesOf(current);
  const returns = returnsOf(current, recipients);
  const earlier = issuesOf(previous);
  const quantityOf = (row: { quantity: number }) => row.quantity;
  const dayOf = (row: Issue) => row.day;

  const posted = sumByBucket(issues, buckets, dayOf, quantityOf);
  const before = sumByBucket(earlier, previousBuckets, dayOf, quantityOf);
  const previousPosted = buckets.map((_, index) => before[index] ?? 0);

  const list: OutboundDocumentRow[] = current.documents
    .filter((document) => document.doc_type === "OUTBOUND")
    .map((document) => {
      const asked = dayKey(document.document_date);
      return {
        document,
        requestNo: requestNos.get(document.document_no) ?? "",
        // Phiếu lập trước kỳ nhưng ghi sổ trong kỳ được tính vào ngày ghi sổ.
        day:
          bucketIndex(buckets, asked) >= 0
            ? asked
            : dayKey(document.posted_at) || asked,
        quantity: lineSum(
          document,
          document.status === "POSTED" ? "posted" : "expected",
        ),
      };
    })
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        b.document.document_no.localeCompare(a.document.document_no),
    );
  const live = list.filter((row) => row.document.status !== "CANCELLED");
  const open = live.filter((row) => OPEN_STATUSES.has(row.document.status));
  const done = live.filter((row) => !OPEN_STATUSES.has(row.document.status));

  const required = sumByBucket(
    live,
    buckets,
    (row) => row.day,
    (row) => lineSum(row.document, "expected"),
  );
  const openScanned = sum(
    open.map((row) =>
      Math.min(
        lineSum(row.document, "scanned"),
        lineSum(row.document, "expected"),
      ),
    ),
  );
  const openExpected = sum(
    open.map((row) => lineSum(row.document, "expected")),
  );
  /** Phiếu đã ghi sổ mà xuất ít hơn toa (kho cho xuất thiếu có lý do). */
  const short = sum(
    done.map((row) =>
      Math.max(
        0,
        lineSum(row.document, "expected") - lineSum(row.document, "posted"),
      ),
    ),
  );

  const knownRequests = new Set(list.map((row) => row.requestNo));
  const waiting = groupBy(
    matches.filter(
      (line) =>
        line.state === "waiting" &&
        !line.rejected &&
        line.outboundNo === "" &&
        line.requestNo !== "" &&
        !knownRequests.has(line.requestNo),
    ),
    (line) => line.requestNo,
  );
  const openRequests: OpenRequest[] = [
    ...open.map((row) => ({
      key: row.document.id,
      requestNo: row.requestNo || row.document.document_no,
      partner: row.document.counterpart,
      day: row.day,
      expected: lineSum(row.document, "expected"),
      scanned: lineSum(row.document, "scanned"),
      documentId: row.document.id,
    })),
    ...[...waiting].map(([requestNo, lines]) => ({
      key: requestNo,
      requestNo,
      partner: lines[0].fileName,
      day: dayKey(lines[0].uploadedAt),
      expected: sum(lines.map((line) => line.required)),
      scanned: 0,
      documentId: "",
    })),
  ].sort((a, b) => b.scanned - a.scanned || a.day.localeCompare(b.day));

  const recipientRows = [...groupBy(issues, (row) => row.recipient)]
    .map(([key, rows]) => ({
      key,
      cells: sumByBucket(rows, buckets, dayOf, quantityOf),
      total: sum(rows.map(quantityOf)),
    }))
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key, "vi"));

  const names = new Map<string, string>();
  for (const row of current.rows) names.set(row.sku_code, row.sku_name);
  for (const { document } of list)
    for (const line of document.reportLines ?? [])
      if (line.name) names.set(line.sku, line.name);

  const totalPosted = sum(issues.map(quantityOf));
  const totalReturned = sum(returns.map(quantityOf));
  return {
    posted,
    previousPosted,
    required,
    list,
    openRequests,
    recipientRows,
    recipients: groupsOf(
      issues,
      returns,
      (row) => row.recipient,
      (row) => row.recipient,
    ),
    skus: groupsOf(
      issues,
      [],
      (row) => row.sku,
      (row) => row.sku,
    ),
    creators: groupsOf(
      issues,
      [],
      (row) => row.creator,
      (row) => row.sku,
    ),
    returnedSkus: [...groupBy(returns, (row) => row.sku)]
      .map(([key, rows]) => ({ key, quantity: sum(rows.map(quantityOf)) }))
      .sort((a, b) => b.quantity - a.quantity || a.key.localeCompare(b.key)),
    statuses: [...new Set(list.map((row) => row.document.status))],
    skuName: (sku: string) => names.get(sku) ?? "",
    totals: {
      required: sum(live.map((row) => lineSum(row.document, "expected"))),
      requests: live.length,
      scanned: totalPosted + openScanned,
      openScanned,
      unscanned: Math.max(0, openExpected - openScanned),
      openExpected,
      openDocuments: open.length,
      short,
      posted: totalPosted,
      postedDocuments: new Set(issues.map((row) => row.documentNo)).size,
      previousPosted: sum(earlier.map(quantityOf)),
      returned: totalReturned,
      returnDocuments: new Set(returns.map((row) => row.documentNo)).size,
      net: totalPosted - totalReturned,
    },
  };
}

export type OutboundReportData = ReturnType<typeof buildOutboundReport>;

/** Dòng SKU của toa, đọc từ `/reports/import-match`. */
export function matchLinesOf(payload: unknown): MatchLine[] {
  return listOf((payload as Raw | undefined)?.rows).flatMap((row) => {
    const failed = FAILED.has(text(row.validation_status, ""));
    const cancelled =
      text(row.source_request_status, "") === "CANCELLED" ||
      text(row.outbound_status, "") === "CANCELLED";
    // Tệp chưa đọc xong không có dòng nào để đối chiếu; toa hủy không cần xuất.
    if (!failed && (cancelled || row.row_no == null)) return [];
    const scanned = n(row.scanned_qty);
    const state: MatchState = failed
      ? "error"
      : row.is_fully_matched === true
        ? "matched"
        : scanned > 0 || text(row.outbound_status, "") === "SCANNING"
          ? "scanning"
          : "waiting";
    return [
      {
        key: text(row.id, ""),
        requestNo: text(row.source_request_no, ""),
        sku: text(row.sku_code, ""),
        required: n(row.required_qty),
        scanned,
        state,
        message: text(row.error_message, "") || text(row.error_code, ""),
        outboundNo: text(row.outbound_no, ""),
        fileName: text(row.source_file_name, ""),
        rowNo: text(row.row_no, ""),
        uploadedAt: text(row.uploaded_at, ""),
        uploadedBy: text(row.uploaded_by_name, ""),
        rejected: text(row.import_status, "") === "REJECTED",
      },
    ];
  });
}

export function matchSummary(lines: MatchLine[]) {
  const count = (state: MatchState) =>
    lines.filter((line) => line.state === state).length;
  return {
    total: lines.length,
    matched: count("matched"),
    scanning: count("scanning"),
    waiting: count("waiting"),
    error: count("error"),
    errors: lines.filter((line) => line.state === "error"),
  };
}
