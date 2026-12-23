import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";

const { accounts } = vi.hoisted(() => ({
  accounts: { current: undefined as unknown },
}));
vi.mock("@/modules/inbound/hooks/use-inbound-misa", () => ({
  useInboundMisaAccounts: () => ({ data: accounts.current }),
}));

import { InboundAccountField } from "./InboundAccountField";

const chart = {
  debitDefault: "156",
  creditDefault: "331",
  accounts: [
    { number: "1111", name: "Tiền Việt Nam", debit: false },
    { number: "152", name: "Nguyên liệu, vật liệu", debit: true },
    { number: "156", name: "Hàng hóa", debit: true },
    { number: "331", name: "Phải trả cho người bán", debit: false },
  ],
};

function show(side: "debit" | "credit", onChange = vi.fn()) {
  function Host() {
    const [value, setValue] = useState("");
    return (
      <InboundAccountField
        side={side}
        warehouseId="WH-1"
        aria-label="TK"
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  renderWithProviders(<Host />);
  return { input: screen.getByRole("combobox", { name: "TK" }), onChange };
}
const optionTexts = () =>
  screen.queryAllByRole("option").map((row) => row.textContent);

afterEach(cleanupTestState);

it("TK Nợ mở ra nhóm hàng tồn kho, gõ thì tìm mọi tài khoản theo số hoặc tên", () => {
  accounts.current = chart;
  const { input, onChange } = show("debit");
  expect(input).toHaveValue("156");
  fireEvent.focus(input);
  expect(optionTexts()).toEqual(["152Nguyên liệu, vật liệu", "156Hàng hóa"]);
  fireEvent.change(input, { target: { value: "tien viet" } });
  expect(optionTexts()).toEqual(["1111Tiền Việt Nam"]);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onChange).toHaveBeenLastCalledWith("1111");
  expect(input).toHaveValue("1111");
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("TK Có hiện mọi tài khoản; số không có trên MISA thì trả lại tài khoản cũ", () => {
  accounts.current = chart;
  const { input, onChange } = show("credit");
  expect(input).toHaveValue("331");
  fireEvent.focus(input);
  expect(optionTexts()).toHaveLength(4);
  fireEvent.change(input, { target: { value: "3311" } });
  expect(screen.getByText("Không có tài khoản phù hợp.")).toBeVisible();
  fireEvent.blur(input);
  expect(onChange).not.toHaveBeenCalled();
  expect(input).toHaveValue("331");
});

it("chưa đọc được danh mục MISA thì gợi ý sẵn và nhận số gõ tay", () => {
  accounts.current = undefined;
  const { input, onChange } = show("credit");
  expect(input).toHaveValue("3311");
  fireEvent.focus(input);
  expect(optionTexts()).toEqual(["3311", "1111", "1121"]);
  fireEvent.change(input, { target: { value: "331" } });
  fireEvent.blur(input);
  expect(onChange).toHaveBeenCalledWith("331");
});
