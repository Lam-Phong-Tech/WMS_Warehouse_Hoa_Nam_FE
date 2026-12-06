import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { PrivacyPolicyPage } from "@/modules/auth/pages/PrivacyPolicyPage";
import { ROUTES } from "@/shared/constants/routes";
import { useLanguageStore } from "@/shared/i18n/language.store";

describe("PrivacyPolicyPage", () => {
  beforeEach(() => {
    useLanguageStore.setState({ language: "vi" });
  });

  it("renders the Hoa Nam Scanner privacy policy at the public route", () => {
    expect(ROUTES.PRIVACY_POLICY).toBe("/chinh-sach-bao-mat");

    render(
      <MemoryRouter initialEntries={[ROUTES.PRIVACY_POLICY]}>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", {
        name: /CHÍNH SÁCH BẢO MẬT ỨNG DỤNG HOA NAM SCANNER/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/không lưu và không gửi hình ảnh từ camera/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "hoanamtools@gmail.com" }),
    ).toHaveAttribute("href", "mailto:hoanamtools@gmail.com");
    expect(screen.getByRole("link", { name: "0913209259" })).toHaveAttribute(
      "href",
      "tel:0913209259",
    );
    expect(screen.getByText(/Số 20 Ngách 25, Ngõ 61/)).toBeInTheDocument();
    expect(screen.getByText(/Phố Lạc Trung/)).toBeInTheDocument();
    expect(
      screen.getByText(/Phường Vĩnh Tuy, TP\. Hà Nội/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "0964 145 148" })).toHaveAttribute(
      "href",
      "tel:0964145148",
    );
    expect(
      screen.getByRole("link", { name: "hoanamtools2000@gmail.com" }),
    ).toHaveAttribute("href", "mailto:hoanamtools2000@gmail.com");
  });
});
