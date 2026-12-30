import { useState } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import { muiTheme } from "@/shared/ui/theme/mui-adapter";
import { UiAutocomplete, type UiAutocompleteProps } from "./UiAutocomplete";

const OPTIONS = [{ value: "SUP-1", label: "NCC-001 - Honda" }];

function Host({
  filterMode,
}: {
  filterMode?: UiAutocompleteProps["filterMode"];
}) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <MuiThemeProvider theme={muiTheme}>
      <UiAutocomplete
        label="Nhà cung cấp"
        options={OPTIONS}
        value={value}
        onChange={(next) => setValue(next == null ? null : String(next))}
        filterMode={filterMode}
      />
    </MuiThemeProvider>
  );
}

describe("UiAutocomplete filterMode", () => {
  it("local mode filters options by the typed text", async () => {
    const user = userEvent.setup();
    render(<Host />);
    const input = screen.getByLabelText("Nhà cung cấp");
    await user.type(input, "zzz");

    expect(
      screen.queryByRole("option", { name: "NCC-001 - Honda" }),
    ).toBeNull();
  });

  it("server mode keeps options returned by the caller", async () => {
    const user = userEvent.setup();
    render(<Host filterMode="server" />);
    const input = screen.getByLabelText("Nhà cung cấp");
    await user.type(input, "zzz");

    expect(
      screen.getByRole("option", { name: "NCC-001 - Honda" }),
    ).toBeInTheDocument();
  });
});

describe("UiAutocomplete chọn một, danh sách do server lọc", () => {
  it("giữ chữ đang gõ khi danh sách tải lại với object mới", async () => {
    const user = userEvent.setup();
    function Reloading() {
      const [, setKeyword] = useState("");
      return (
        <MuiThemeProvider theme={muiTheme}>
          <UiAutocomplete
            label="Khách hàng"
            options={[{ value: "KH-1", label: "KH-1 - Minh Phát" }]}
            value="KH-1"
            onChange={() => undefined}
            onInputChange={setKeyword}
            filterMode="server"
          />
        </MuiThemeProvider>
      );
    }
    render(<Reloading />);
    const input = screen.getByLabelText("Khách hàng");
    expect(input).toHaveValue("KH-1 - Minh Phát");
    await user.clear(input);
    await user.type(input, "bình");
    expect(input).toHaveValue("bình");
  });
});

describe("UiAutocomplete columns", () => {
  it("bảng chọn hai cột: có đầu cột, tìm được theo tên, ô hiện mã · tên", async () => {
    const user = userEvent.setup();
    function Columns() {
      const [value, setValue] = useState<string | null>(null);
      return (
        <MuiThemeProvider theme={muiTheme}>
          <UiAutocomplete
            label="Nhóm"
            columns={["Mã nhóm", "Tên nhóm"]}
            options={[
              { value: "1", label: "DLMB", description: "Đại lý miền Bắc" },
              { value: "2", label: "VIP", description: "Khách VIP" },
            ]}
            value={value}
            onChange={(next) => setValue(next == null ? null : String(next))}
          />
        </MuiThemeProvider>
      );
    }
    render(<Columns />);
    const input = screen.getByLabelText("Nhóm");
    await user.click(input);
    expect(screen.getByText("Mã nhóm")).toBeInTheDocument();
    await user.type(input, "miền");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.click(screen.getByRole("option", { name: /DLMB/ }));
    expect(input).toHaveValue("DLMB · Đại lý miền Bắc");
  });
});

describe("UiAutocomplete freeText", () => {
  function FreeText() {
    const [value, setValue] = useState<string | null>(null);
    const [text, setText] = useState("");
    return (
      <MuiThemeProvider theme={muiTheme}>
        <UiAutocomplete
          label="Tên khách"
          options={OPTIONS}
          value={value}
          onChange={(next) => setValue(next == null ? null : String(next))}
          freeText={{ value: text, onChange: setText, maxLength: 10 }}
        />
        <output data-testid="text">{text}</output>
      </MuiThemeProvider>
    );
  }

  it("giữ nguyên chữ tự gõ khi rời ô và tôn trọng độ dài tối đa", async () => {
    const user = userEvent.setup();
    render(<FreeText />);
    const input = screen.getByLabelText("Tên khách");
    await user.type(input, "Anh Nam Hà Nội");
    await user.tab();
    expect(input).toHaveValue("Anh Nam Hà");
    expect(screen.getByTestId("text")).toHaveTextContent("Anh Nam Hà");
  });
});
