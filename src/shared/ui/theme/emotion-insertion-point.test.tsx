import { StyledEngineProvider, styled } from "@mui/material/styles";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { pinEmotionInsertionPoint } from "./emotion-insertion-point";

const Box = styled("div")({ color: "rgb(1, 2, 3)" });
const added: HTMLElement[] = [];
const addSheet = (id: string) => {
  const sheet = document.createElement("style");
  sheet.id = id;
  document.head.append(sheet);
  added.push(sheet);
  return sheet;
};

afterEach(() => added.splice(0).forEach((sheet) => sheet.remove()));

describe("emotion-insertion-point", () => {
  it("chèn style MUI sau CSS toàn cục và trước CSS nạp theo trang", () => {
    const globalCss = addSheet("global");
    pinEmotionInsertionPoint();
    // F5 tại trang: CSS của trang có mặt trước lần render đầu tiên.
    const pageCss = addSheet("page");

    render(
      <StyledEngineProvider injectFirst>
        <Box />
      </StyledEngineProvider>,
    );

    const mui = document.head.querySelector("style[data-emotion]")!;
    const after = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(globalCss.compareDocumentPosition(mui) & after).toBeTruthy();
    expect(mui.compareDocumentPosition(pageCss) & after).toBeTruthy();
  });
});
