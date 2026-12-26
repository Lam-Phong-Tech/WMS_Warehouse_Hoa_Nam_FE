import InboundReport from "@/modules/reports/screens/inbound/InboundReport";

/** RPT-01 — route /reports/inventory-flow, Báo cáo nhập kho. */
export default function InventoryFlowReportPage() {
  return (
    <div data-testid="wwhn-258-report-screen">
      <InboundReport />
    </div>
  );
}
