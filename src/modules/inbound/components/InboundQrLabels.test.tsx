import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import { CreateInboundQrDrawer } from "./CreateInboundQrDrawer";
import { PrintInboundQrDialog } from "./PrintInboundQrDialog";
import {
  inboundQrLabelsService,
  type InboundQrLabel,
} from "../services/inboundQrLabelsService";

vi.mock("./InboundQrImage", () => ({
  InboundQrImage: ({ payload }: { payload: string }) => (
    <span data-testid="qr-payload">{payload}</span>
  ),
}));

const label: InboundQrLabel = {
  id: "LABEL-1",
  sku_id: "SKU-1",
  sku_code: "DSM17-100B",
  label_type: "PRODUCT",
  item_code: "012403178740",
  serial: "012403178740",
  payload: "HN1|SKU=DSM17-100B|ITEM=012403178740|SER=012403178740",
  printed_at: null,
};

describe("inbound QR labeling", () => {
  it("searches SKUs and retains leading zeroes in the preview and create request", async () => {
    const skus = vi
      .spyOn(inboundQrLabelsService, "skus")
      .mockImplementation(async (_, keyword) =>
        keyword === "máy mài"
          ? [
              {
                sku_id: label.sku_id,
                sku_code: label.sku_code,
                sku_name: "Máy mài góc",
              },
            ]
          : [],
      );
    const create = vi
      .spyOn(inboundQrLabelsService, "create")
      .mockResolvedValue(label);
    const onCreated = vi.fn();
    renderWithProviders(
      <CreateInboundQrDrawer onClose={vi.fn()} onCreated={onCreated} />,
    );
    fireEvent.change(await screen.findByRole("combobox", { name: /Mã SKU/u }), {
      target: { value: "máy mài" },
    });
    fireEvent.click(
      await screen.findByRole("option", { name: "DSM17-100B · Máy mài góc" }),
    );
    expect(skus).toHaveBeenCalledWith(
      "PRODUCT",
      "máy mài",
      expect.any(AbortSignal),
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: /Serial trên thân máy/u }),
      { target: { value: "012403178740" } },
    );
    expect(screen.getByTestId("qr-payload")).toHaveTextContent(label.payload);
    fireEvent.click(screen.getByRole("button", { name: "Tạo mã QR" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    expect(create).toHaveBeenCalledWith(
      {
        type: "PRODUCT",
        sku_id: "SKU-1",
        serial: label.serial,
        item_code: label.item_code,
      },
      expect.anything(),
    );
  });

  it("sends the ordered labels to the selected printer and confirms printing separately", async () => {
    vi.spyOn(inboundQrLabelsService, "printers").mockResolvedValue([
      {
        id: "packing",
        printer_code: "PACK-01",
        printer_name: "Máy in phiếu xuất",
        supports_inbound_qr_a4: false,
      },
      {
        id: "a4",
        printer_code: "A4-01",
        printer_name: "Máy in kho A4",
        supports_inbound_qr_a4: true,
      },
    ]);
    const send = vi
      .spyOn(inboundQrLabelsService, "print")
      .mockImplementation(async (job) => ({
        id: job.job_id,
        status: "ACCEPTED",
      }));
    const confirm = vi
      .spyOn(inboundQrLabelsService, "confirm")
      .mockImplementation(async (id) => ({ id }));
    const onConfirmed = vi.fn();
    const labels = Array.from({ length: 7 }, (_, i) => ({
      ...label,
      id: `LABEL-${i}`,
    }));
    renderWithProviders(
      <PrintInboundQrDialog
        labels={labels}
        onClose={vi.fn()}
        onConfirmed={onConfirmed}
      />,
    );

    fireEvent.mouseDown(
      await screen.findByRole("combobox", { name: "Bố trí trên giấy A4" }),
    );
    fireEvent.click(
      within(await screen.findByRole("listbox")).getByText(
        "2 × 3 · 6 mã/trang",
      ),
    );
    expect(screen.getByText("7 mã QR · 2 trang A4")).toBeInTheDocument();
    expect(screen.getAllByTestId("qr-payload")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    expect(screen.getAllByTestId("qr-payload")).toHaveLength(1);

    const picker = screen.getByRole("combobox", { name: "Máy in" });
    await waitFor(() =>
      expect(picker).not.toHaveAttribute("aria-disabled", "true"),
    );
    fireEvent.mouseDown(picker);
    const printers = within(await screen.findByRole("listbox"));
    expect(printers.getByRole("option", { name: /PACK-01/u })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    fireEvent.click(printers.getByRole("option", { name: /A4-01/u }));
    fireEvent.click(screen.getByRole("button", { name: "In 7 mã QR" }));
    const confirmation = await screen.findByRole("button", {
      name: "Xác nhận đã in",
    });
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      printer_id: "a4",
      layout: "large",
      label_ids: labels.map(({ id }) => id),
    });
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(confirmation);
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
    expect(confirm.mock.calls[0]?.[0]).toEqual(send.mock.calls[0]?.[0].job_id);
  });
});
