/**
 * Dữ liệu mẫu của bản giao diện đã chốt 26/12/2026 (kỳ 20/12 – 26/12/2026).
 * Chỉ dùng để kiểm tra giao diện; ứng dụng thật luôn đọc API.
 */
export type MockHandler = (params: Record<string, unknown>) => unknown;
export type MockApi = {
  /** http.get: trả thẳng phần `data`. */
  get?: Record<string, MockHandler>;
  /** http.getPage: trả `{ data, meta }`. */
  page?: Record<string, MockHandler>;
  /** Câu trả lời khi mở `state=empty`, cho API không trả danh sách rỗng. */
  empty?: Record<string, unknown>;
};

export const pageOf = (rows: unknown[]) => ({
  data: rows,
  meta: { current_page: 1, last_page: 1, total: rows.length, per_page: 200 },
});

export const SKU = {
  JZ: ["DCJZ1240", "Máy khoan/vặn vít pin", "PRODUCT"],
  PL: ["DCPL2045", "Máy vặn vít pin không chổi than", "PRODUCT"],
  SM: ["DCSM03-100", "Máy mài góc pin không chổi than", "PRODUCT"],
  PB: ["DCPB358", "Máy siết bu lông tác động pin", "PRODUCT"],
  ZC: ["DCZC02-26", "Khoan búa pin không chổi than", "PRODUCT"],
  ZK: ["DCZC13", "Khoan búa dùng pin", "PRODUCT"],
  PIN: ["LK-PIN-20V", "Pin 20V", "COMPONENT"],
  SAC: ["LK-SAC-20V", "Bộ sạc 20V", "COMPONENT"],
  CAP: ["LK-DC-13", "Đầu cặp 13 mm", "COMPONENT"],
} as const;
export type SkuKey = keyof typeof SKU;
export type Lines = Partial<Record<SkuKey, number>>;

export const at = (day: string, time: string) =>
  `2026-${day.slice(3)}-${day.slice(0, 2)}T${time}:00+07:00`;
export const iso = (day: string) => `2026-${day.slice(3)}-${day.slice(0, 2)}`;

export const NCC = [
  "NCC Đông Thành",
  "NCC Thiên Phú",
  "NCC Minh Quang",
  "NCC Hải Long",
] as const;
export const DEALER = [
  "Đại lý Bình Minh",
  "Đại lý Tân Phát",
  "Đại lý Phú Cường",
  "Đại lý An Khang",
  "Cửa hàng Hòa Bình",
] as const;

export type SampleDocument = {
  no: string;
  day: string;
  time: string;
  partner: string;
  lines: Lines;
  status: "POSTED" | "SCANNING" | "DRAFT" | "CANCELLED";
  creator: string;
  scanned: number;
  /** Mã toa của phiếu xuất. */
  request?: string;
};

const doc = (
  no: string,
  day: string,
  time: string,
  partner: string,
  lines: Lines,
  status: SampleDocument["status"],
  creator: string,
  scanned: number,
  request?: string,
): SampleDocument => ({
  no,
  day,
  time,
  partner,
  lines,
  status,
  creator,
  scanned,
  request,
});

const TK = "Thủ kho 1";
const NV = "Nhân viên kho 2";

export const INBOUND: SampleDocument[] = [
  doc(
    "IN-2026-00418",
    "26/12",
    "10:12",
    NCC[1],
    { JZ: 80, SM: 40 },
    "SCANNING",
    TK,
    84,
  ),
  doc(
    "IN-2026-00417",
    "26/12",
    "08:45",
    NCC[0],
    { JZ: 100, PL: 60, SM: 80 },
    "POSTED",
    TK,
    240,
  ),
  doc("IN-2026-00416", "25/12", "16:30", NCC[2], { PB: 60 }, "DRAFT", NV, 0),
  doc(
    "IN-2026-00415",
    "25/12",
    "09:20",
    NCC[0],
    { PB: 80, ZC: 100 },
    "POSTED",
    TK,
    180,
  ),
  doc("IN-2026-00414", "24/12", "14:05", NCC[3], { SM: 96 }, "POSTED", NV, 96),
  doc(
    "IN-2026-00413",
    "24/12",
    "08:50",
    NCC[1],
    { JZ: 90, ZK: 60 },
    "POSTED",
    TK,
    150,
  ),
  doc(
    "IN-2026-00412",
    "23/12",
    "09:14",
    NCC[0],
    { JZ: 120, PL: 100, ZC: 100 },
    "POSTED",
    TK,
    320,
  ),
  doc(
    "IN-2026-00411",
    "23/12",
    "08:30",
    NCC[2],
    { PL: 40 },
    "CANCELLED",
    NV,
    0,
  ),
  doc(
    "IN-2026-00410",
    "22/12",
    "15:10",
    NCC[3],
    { PB: 60, SM: 50 },
    "POSTED",
    NV,
    110,
  ),
  doc("IN-2026-00409", "22/12", "10:25", NCC[1], { ZK: 75 }, "POSTED", TK, 75),
  doc("IN-2026-00408", "21/12", "09:00", NCC[0], { PL: 90 }, "POSTED", TK, 90),
  doc(
    "IN-2026-00407",
    "20/12",
    "13:40",
    NCC[2],
    { PB: 70, ZC: 65 },
    "POSTED",
    NV,
    135,
  ),
];

export const OUTBOUND: SampleDocument[] = [
  doc(
    "OUT-2026-00742",
    "26/12",
    "10:30",
    DEALER[0],
    { SM: 56, ZC: 40 },
    "SCANNING",
    TK,
    58,
    "TOA-2612-02",
  ),
  doc(
    "OUT-2026-00741",
    "26/12",
    "09:05",
    DEALER[1],
    { JZ: 70, SM: 50 },
    "POSTED",
    TK,
    120,
    "TOA-2612-01",
  ),
  doc(
    "OUT-2026-00740",
    "26/12",
    "08:20",
    DEALER[4],
    { JZ: 18 },
    "DRAFT",
    NV,
    0,
    "TOA-2512-03",
  ),
  doc(
    "OUT-2026-00739",
    "25/12",
    "15:45",
    DEALER[0],
    { JZ: 90, PL: 60, ZC: 60 },
    "POSTED",
    TK,
    210,
    "TOA-2512-02",
  ),
  doc(
    "OUT-2026-00738",
    "25/12",
    "10:10",
    DEALER[2],
    { PB: 84 },
    "POSTED",
    NV,
    84,
    "TOA-2512-01",
  ),
  doc(
    "OUT-2026-00737",
    "24/12",
    "16:00",
    DEALER[3],
    { ZK: 65 },
    "POSTED",
    NV,
    65,
    "TOA-2412-02",
  ),
  doc(
    "OUT-2026-00736",
    "24/12",
    "09:30",
    DEALER[1],
    { PL: 80, SM: 60 },
    "POSTED",
    TK,
    140,
    "TOA-2412-01",
  ),
  doc(
    "OUT-2026-00735",
    "23/12",
    "14:15",
    DEALER[0],
    { ZC: 95, PB: 80 },
    "POSTED",
    TK,
    175,
    "TOA-2312-02",
  ),
  doc(
    "OUT-2026-00734",
    "23/12",
    "11:00",
    DEALER[4],
    { PL: 24 },
    "CANCELLED",
    NV,
    0,
    "TOA-2312-01",
  ),
  doc(
    "OUT-2026-00733",
    "22/12",
    "13:20",
    DEALER[2],
    { SM: 92 },
    "POSTED",
    NV,
    92,
    "TOA-2212-01",
  ),
  doc(
    "OUT-2026-00732",
    "21/12",
    "15:30",
    DEALER[3],
    { JZ: 48 },
    "POSTED",
    TK,
    48,
    "TOA-2112-01",
  ),
  doc(
    "OUT-2026-00731",
    "20/12",
    "10:00",
    DEALER[1],
    { ZK: 50, PL: 60 },
    "POSTED",
    TK,
    110,
    "TOA-2012-01",
  ),
];

/** Phiếu đảo: số dương là hàng quay lại kho, số âm là trừ hàng đã nhập. */
export const REVERSALS = [
  {
    no: "REV-2026-00023",
    day: "26/12",
    time: "11:20",
    of: "OUT-2026-00737",
    sku: "ZK",
    qty: 8,
  },
  {
    no: "REV-2026-00022",
    day: "26/12",
    time: "09:40",
    of: "OUT-2026-00739",
    sku: "PL",
    qty: 10,
  },
  {
    no: "REV-2026-00021",
    day: "24/12",
    time: "16:35",
    of: "IN-2026-00413",
    sku: "JZ",
    qty: -12,
  },
] as const;

/** Linh kiện xuất cho phiếu bảo hành. */
export const COMPONENT_ISSUES = [
  {
    no: "WC-2026-0150",
    day: "26/12",
    time: "08:30",
    of: "BH-2026-0150",
    partner: DEALER[2],
    lines: { CAP: 1 },
  },
  {
    no: "WC-2026-0148",
    day: "26/12",
    time: "09:20",
    of: "BH-2026-0148",
    partner: DEALER[1],
    lines: { PIN: 1 },
  },
  {
    no: "WC-2026-0149",
    day: "25/12",
    time: "11:00",
    of: "BH-2026-0149",
    partner: DEALER[0],
    lines: { SAC: 1 },
  },
  {
    no: "WC-2026-0147",
    day: "25/12",
    time: "14:20",
    of: "BH-2026-0147",
    partner: DEALER[3],
    lines: { PIN: 1 },
  },
  {
    no: "WC-2026-0146",
    day: "25/12",
    time: "16:10",
    of: "BH-2026-0146",
    partner: DEALER[1],
    lines: { CAP: 1 },
  },
  {
    no: "WC-2026-0145",
    day: "24/12",
    time: "09:30",
    of: "BH-2026-0145",
    partner: DEALER[0],
    lines: { PIN: 2 },
  },
  {
    no: "WC-2026-0144",
    day: "22/12",
    time: "10:15",
    of: "BH-2026-0144",
    partner: DEALER[2],
    lines: { CAP: 1, SAC: 1 },
  },
  {
    no: "WC-2026-0141",
    day: "22/12",
    time: "14:40",
    of: "BH-2026-0141",
    partner: DEALER[0],
    lines: { SAC: 1 },
  },
  {
    no: "WC-2026-0143",
    day: "21/12",
    time: "09:50",
    of: "BH-2026-0143",
    partner: DEALER[3],
    lines: { CAP: 2 },
  },
  {
    no: "WC-2026-0142",
    day: "21/12",
    time: "15:05",
    of: "BH-2026-0142",
    partner: DEALER[4],
    lines: { PIN: 2 },
  },
] as const;

/** Sản lượng từng ngày của kỳ trước, 13/12 – 19/12. */
export const PREVIOUS_IN = [120, 150, 95, 260, 210, 205, 190];
export const PREVIOUS_OUT = [96, 60, 110, 150, 170, 230, 164];

export const OPENING: Record<SkuKey, number> = {
  JZ: 420,
  PL: 310,
  SM: 275,
  PB: 188,
  ZC: 240,
  ZK: 96,
  PIN: 64,
  SAC: 40,
  CAP: 52,
};

export const linesOf = (lines: Lines) =>
  Object.entries(lines) as [SkuKey, number][];
export const total = (lines: Lines) =>
  linesOf(lines).reduce((value, [, quantity]) => value + quantity, 0);
