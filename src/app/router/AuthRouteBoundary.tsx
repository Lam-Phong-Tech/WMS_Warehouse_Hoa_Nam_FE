import { Suspense, useEffect, type ReactNode } from "react";
import { AuthRouteLoading } from "@/modules/auth/components/AuthBackdrop";
import { ROUTES } from "@/shared/constants/routes";
import { preloadRoute } from "./route-preload";

/**
 * Cổng loading của các màn auth. Các màn này không đọc dữ liệu lúc mở nên không cần
 * `CoordinatedLoadingBoundary`: cổng đó luôn che trang vài khung hình bằng skeleton
 * sáng, lộ thành một nhịp nháy trắng trên nền kho tối.
 */
export function AuthRouteBoundary({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Hai màn dẫn qua lại nhau; nạp sẵn để lúc bấm không phải chờ tải mã.
    preloadRoute(ROUTES.LOGIN);
    preloadRoute(ROUTES.FORGOT_PASSWORD);
  }, []);
  return <Suspense fallback={<AuthRouteLoading />}>{children}</Suspense>;
}
