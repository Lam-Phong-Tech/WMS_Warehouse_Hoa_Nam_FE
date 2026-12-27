import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ROUTES } from "@/shared/constants/routes";
import { AppCategories } from "@/modules/pv/app-preview/AppCategories";
import { AppDetail } from "@/modules/pv/app-preview/AppDetail";
import { AppHome } from "@/modules/pv/app-preview/AppHome";
import { AppProducts } from "@/modules/pv/app-preview/AppProducts";
import { AppShell } from "@/modules/pv/app-preview/AppShell";
import { AppSupport } from "@/modules/pv/app-preview/AppSupport";
import { viewOf } from "@/modules/pv/app-preview/app-catalog";

/**
 * WWHN-252 — App PV công khai, giao diện theo Zalo mini app của Hoa Nam.
 *
 * Chỉ để XEM: không có giỏ hàng, nên người quản trị bấm thử không tạo đơn thật.
 * Mọi màn nằm trong một đường dẫn `/pv` và phân biệt bằng tham số trên URL, để
 * nút quay lại của trình duyệt và link chia sẻ đều chạy đúng.
 */
export default function PvCatalogPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const productId = params.get("product") ?? "";
  const view = viewOf(params);

  const go = (next: Record<string, string>) =>
    navigate({
      pathname: ROUTES.PV_CATALOG,
      search: new URLSearchParams(next).toString(),
    });
  const openProduct = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("product", id);
    setParams(next);
  };
  const openList = (filters: Record<string, string> = {}) =>
    go({
      view: "products",
      ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    });
  const patchList = (next: Record<string, string | null>) => {
    const patched = new URLSearchParams(params);
    patched.set("view", "products");
    // Đổi bộ lọc phải quay về trang 1, nếu không người dùng rơi vào trang trống.
    if (!("page" in next)) patched.delete("page");
    for (const [name, value] of Object.entries(next)) {
      if (value) patched.set(name, value);
      else patched.delete(name);
    }
    setParams(patched, { replace: !("page" in next) });
  };
  const closeProduct = () => {
    const next = new URLSearchParams(params);
    next.delete("product");
    setParams(next);
  };

  const page = params.get("page") ?? "";
  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [productId, view, page]);

  const back = productId
    ? closeProduct
    : view === "products"
      ? () => go({ view: "categories" })
      : undefined;

  return (
    <AppShell
      view={view}
      dark={productId ? "photo" : view === "home" ? "banner" : undefined}
      onBack={back}
      onSearch={() => openList({ focus: "1" })}
      onTab={(tab) => go(tab === "home" ? {} : { view: tab })}
    >
      {productId ? (
        <AppDetail
          key={productId}
          id={productId}
          onOpen={openProduct}
          onClose={() => openList()}
        />
      ) : view === "products" ? (
        <AppProducts params={params} onPatch={patchList} onOpen={openProduct} />
      ) : view === "categories" ? (
        <AppCategories
          domain={params.get("domain") ?? ""}
          active={params.get("group") ?? ""}
          onChange={(domain, group) =>
            setParams(
              group
                ? { view: "categories", domain, group }
                : { view: "categories", domain },
              { replace: true },
            )
          }
          onOpen={openProduct}
          onList={openList}
        />
      ) : view === "support" ? (
        <AppSupport />
      ) : (
        <AppHome
          onOpen={openProduct}
          onList={openList}
          onCategories={() => go({ view: "categories" })}
        />
      )}
    </AppShell>
  );
}
