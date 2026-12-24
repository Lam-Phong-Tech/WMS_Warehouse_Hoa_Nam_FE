import { lazy } from "react";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthRouteBoundary } from "@/app/router/AuthRouteBoundary";
import { preloadRoute } from "@/app/router/route-preload";
import { ROUTES } from "@/shared/constants/routes";

vi.mock("@/app/router/route-preload", () => ({ preloadRoute: vi.fn() }));

describe("AuthRouteBoundary", () => {
  it("giữ nền kho thay vì skeleton sáng trong lúc tải mã của màn auth", async () => {
    let finish!: (module: { default: () => React.JSX.Element }) => void;
    const Page = lazy(
      () => new Promise<{ default: () => React.JSX.Element }>((resolve) => { finish = resolve; }),
    );
    render(<AuthRouteBoundary><Page /></AuthRouteBoundary>);

    expect(screen.getByTestId("auth-route-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("loading-skeleton")).not.toBeInTheDocument();

    await act(async () => finish({ default: () => <p>auth-page</p> }));
    expect(await screen.findByText("auth-page")).toBeVisible();
    expect(screen.queryByTestId("auth-route-loading")).not.toBeInTheDocument();
  });

  it("hiện trang ngay khung hình đầu khi mã đã có sẵn, và nạp trước hai màn dẫn qua lại nhau", () => {
    render(<AuthRouteBoundary><p>auth-page</p></AuthRouteBoundary>);
    expect(screen.getByText("auth-page")).toBeVisible();
    expect(preloadRoute).toHaveBeenCalledWith(ROUTES.LOGIN);
    expect(preloadRoute).toHaveBeenCalledWith(ROUTES.FORGOT_PASSWORD);
  });
});
