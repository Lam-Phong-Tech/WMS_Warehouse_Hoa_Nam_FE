/**
 * Số liệu của Báo cáo nhập kho, dựng từ một lát cắt `InventoryFlowSnapshot`.
 *
 * Mọi thẻ, biểu đồ và bảng tổng hợp cùng đọc một tập giao dịch nhập (sổ kho)
 * ghép với phiếu của chúng, nên tổng ở các chỗ luôn bằng nhau.
 */
import type {
  FlowDocument,
  InventoryFlowSnapshot,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
import { dayKey } from "@/modules/reports/operations/report-format";
import {
  bucketIndex,
  groupBy,
  runningTotal,
  sum,
  sumByBucket,
  type Bucket,
} from "@/modules/reports/kit/report-scale";

export type Receipt = {
  day: string;
  documentNo: string;
  supplier: string;
  creator: string;
  sku: string;
  quantity: number;
};

export type InboundReversal = {
  key: string;
  documentNo: string;
  postedAt: string;
  originalNo: string;
  supplier: string;
  sku: string;
  creator: string;
  quantity: number;
};

export type InboundDocumentRow = {
  document: FlowDocument;
  skus: string[];
  expected: number;
  received: number;
  day: string;
};

export type InboundGroup = {
  key: string;
  name: string;
  documents: number;
  posted: number;
  net: number;
};

export type InboundDay = {
  key: string;
  documents: number;
  skus: number;
  posted: number;
  cumulative: number;
  previous: number;
  reversed: number;
};

const OPEN_STATUSES = new Set(["DRAFT", "SCANNING"]);
export const isOpenDocument = (status: string) => OPEN_STATUSES.has(status);

function receiptsOf(snapshot: InventoryFlowSnapshot): Receipt[] {
  const documents = documentsByNo(snapshot);
  return snapshot.ledger
    .filter((row) => row.movement_type === "RECEIPT")
    .map((row) => {
      const document = documents.get(row.source_document_no);
      return {
        day: dayKey(row.posted_at),
        documentNo: row.source_document_no,
        supplier: document?.counterpart ?? "",
        creator: document?.created_by_name ?? "",
        sku: row.sku_code,
        quantity: row.qty_delta,
      };
    });
}

const documentsByNo = (snapshot: InventoryFlowSnapshot) =>
  new Map(snapshot.documents.map((row) => [row.document_no, row]));

/** Chỉ đảo phiếu nhập mới làm giảm tồn, nên dấu âm là đủ để nhận ra. */
function reversalsOf(snapshot: InventoryFlowSnapshot): InboundReversal[] {
  const documents = documentsByNo(snapshot);
  return snapshot.ledger
    .filter((row) => row.movement_type === "REVERSAL" && row.qty_delta < 0)
    .map((row) => {
      const reversal = documents.get(row.source_document_no);
      const originalNo = reversal?.counterpart ?? "";
      return {
        key: row.movement_id,
        documentNo: row.source_document_no,
        postedAt: row.posted_at,
        originalNo,
        supplier: documents.get(originalNo)?.counterpart ?? "",
        sku: row.sku_code,
        creator: reversal?.created_by_name ?? "",
        quantity: -row.qty_delta,
      };
    });
}

function groupsOf(
  receipts: Receipt[],
  reversals: InboundReversal[],
  keyOf: (row: { supplier: string; creator: string; sku: string }) => string,
  reversedKeyOf: (row: InboundReversal) => string,
): InboundGroup[] {
  const posted = groupBy(receipts, keyOf);
  const reversed = groupBy(reversals, reversedKeyOf);
  // Hàng đảo của phiếu kỳ trước có thể thuộc nhóm không nhập gì kỳ này; vẫn
  // phải có dòng của nó để tổng nhập ròng khớp với thẻ số ở đầu trang.
  return [...new Set([...posted.keys(), ...reversed.keys()])]
    .map((key) => {
      const rows = posted.get(key) ?? [];
      const quantity = sum(rows.map((row) => row.quantity));
      return {
        key,
        name: key,
        documents: new Set(rows.map((row) => row.documentNo)).size,
        posted: quantity,
        net:
          quantity - sum((reversed.get(key) ?? []).map((row) => row.quantity)),
      };
    })
    .sort((a, b) => b.posted - a.posted || a.key.localeCompare(b.key, "vi"));
}

export function buildInboundReport({
  current,
  previous,
  buckets,
  previousBuckets,
}: {
  current: InventoryFlowSnapshot;
  previous: InventoryFlowSnapshot;
  buckets: Bucket[];
  previousBuckets: Bucket[];
}) {
  const receipts = receiptsOf(current);
  const reversals = reversalsOf(current);
  const earlier = receiptsOf(previous);
  const documents = documentsByNo(current);

  const dayOf = (row: Receipt) => row.day;
  const quantityOf = (row: { quantity: number }) => row.quantity;
  const posted = sumByBucket(receipts, buckets, dayOf, quantityOf);
  const before = sumByBucket(earlier, previousBuckets, dayOf, quantityOf);
  // Kỳ dài gom theo tháng có thể lệch số cột; cột thiếu coi như không phát sinh.
  const previousPosted = buckets.map((_, index) => before[index] ?? 0);
  const reversed = sumByBucket(
    reversals,
    buckets,
    (row) => dayKey(row.postedAt),
    quantityOf,
  );
  const cumulative = runningTotal(posted);
  const byBucket = buckets.map((_, index) =>
    receipts.filter((row) => bucketIndex(buckets, row.day) === index),
  );

  const days: InboundDay[] = buckets.map((bucket, index) => ({
    key: bucket.key,
    documents: new Set(byBucket[index].map((row) => row.documentNo)).size,
    skus: new Set(byBucket[index].map((row) => row.sku)).size,
    posted: posted[index],
    cumulative: cumulative[index],
    previous: previousPosted[index],
    reversed: reversed[index],
  }));

  // Đảo phiếu của kỳ trước vẫn trừ vào nhập ròng kỳ này; người tạo lấy theo
  // phiếu gốc khi phiếu gốc nằm trong kỳ.
  const suppliers = groupsOf(
    receipts,
    reversals,
    (row) => row.supplier,
    (row) => row.supplier,
  );
  const creators = groupsOf(
    receipts,
    reversals,
    (row) => row.creator,
    (row) => documents.get(row.originalNo)?.created_by_name ?? "",
  );
  const skus = groupsOf(
    receipts,
    reversals,
    (row) => row.sku,
    (row) => row.sku,
  );

  const names = new Map<string, string>();
  for (const row of current.rows) names.set(row.sku_code, row.sku_name);
  for (const document of current.documents)
    for (const line of document.reportLines ?? [])
      if (line.name) names.set(line.sku, line.name);

  const list: InboundDocumentRow[] = current.documents
    .filter((document) => document.doc_type === "INBOUND")
    .map((document) => {
      const lines = document.reportLines ?? [];
      return {
        document,
        skus: [...new Set(lines.map((line) => line.sku))],
        expected: sum(lines.map((line) => line.expected)),
        received: sum(
          lines.map((line) =>
            document.status === "POSTED" ? line.posted : line.scanned,
          ),
        ),
        day: dayKey(document.document_date) || dayKey(document.posted_at),
      };
    })
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        b.document.document_no.localeCompare(a.document.document_no),
    );
  const open = list.filter((row) => isOpenDocument(row.document.status));

  const statuses = [...groupBy(list, (row) => row.document.status)].map(
    ([status, rows]) => ({ status, count: rows.length }),
  );

  const totalPosted = sum(posted);
  const totalReversed = sum(reversals.map(quantityOf));
  return {
    receipts,
    reversals,
    days,
    posted,
    previousPosted,
    cumulative,
    previousCumulative: runningTotal(previousPosted),
    suppliers,
    creators,
    skus,
    list,
    open,
    statuses,
    skuName: (sku: string) => names.get(sku) ?? "",
    totals: {
      posted: totalPosted,
      previousPosted: sum(earlier.map(quantityOf)),
      reversed: totalReversed,
      reversalDocuments: new Set(reversals.map((row) => row.documentNo)).size,
      net: totalPosted - totalReversed,
      postedDocuments: new Set(receipts.map((row) => row.documentNo)).size,
      skus: new Set(receipts.map((row) => row.sku)).size,
      openQuantity: sum(open.map((row) => row.expected)),
      openScanned: sum(open.map((row) => row.received)),
    },
  };
}

export type InboundReportData = ReturnType<typeof buildInboundReport>;

/** Bảng nhà cung cấp × mã hàng: các mã lớn nhất đứng riêng, còn lại gộp. */
export function supplierMatrix(data: InboundReportData, columns = 6) {
  const heads = data.skus
    .filter((group) => group.posted > 0)
    .slice(0, columns)
    .map((group) => group.key);
  const rest = data.skus.slice(columns).some((group) => group.posted > 0);
  const shown = new Set(heads);
  const suppliers = data.suppliers.filter((group) => group.posted > 0);
  const rows = suppliers.map((supplier) => {
    const own = data.receipts.filter((row) => row.supplier === supplier.key);
    return {
      key: supplier.key,
      cells: heads.map((sku) =>
        sum(own.filter((row) => row.sku === sku).map((row) => row.quantity)),
      ),
      other: sum(
        own.filter((row) => !shown.has(row.sku)).map((row) => row.quantity),
      ),
      total: supplier.posted,
    };
  });
  return {
    heads,
    rest,
    rows,
    totals: heads.map((_, index) => sum(rows.map((row) => row.cells[index]))),
    otherTotal: sum(rows.map((row) => row.other)),
  };
}
