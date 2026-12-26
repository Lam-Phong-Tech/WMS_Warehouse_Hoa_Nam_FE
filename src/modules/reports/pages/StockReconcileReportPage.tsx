import StockReport from "@/modules/reports/screens/stock/StockReport";

/** RPT-02 — route /reports/stock-reconcile, Báo cáo tồn kho và đối soát. */
export default function StockReconcileReportPage() {
  return (
    <div data-testid="wwhn-258-report-screen">
      <StockReport />
    </div>
  );
}
