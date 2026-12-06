import { Link } from "react-router-dom";
import { Box } from "@/shared/ui";
import { ROUTES } from "@/shared/constants/routes";
import { useT } from "@/shared/i18n/useT";
import {
  PRIVACY_COMPANY_EMAIL,
  PRIVACY_COMPANY_PHONE_DISPLAY,
  PRIVACY_COMPANY_PHONE_TEL,
  PRIVACY_DELETION_EMAIL,
  PRIVACY_DELETION_PHONE,
} from "@/modules/auth/pages/privacy-policy-contacts";

/**
 * Chính sách bảo mật Hoa Nam Scanner — trang CÔNG KHAI (ngoài ProtectedRoute,
 * xem app/router/index.tsx) tại /chinh-sach-bao-mat để App Store Connect /
 * reviewer mở trực tiếp không cần đăng nhập:
 * https://khohoanamfe.lptech.info.vn/chinh-sach-bao-mat
 *
 * Mọi câu chữ đi qua i18n (privacyPolicy.*) — không hard-code JSX text để
 * qua hàng rào i18n; màu lấy từ CSS vars --ops-* theo DESIGN_FOUNDATIONS.
 */
export function PrivacyPolicyPage() {
  const t = useT();
  const sections = [
    {
      title: t("privacyPolicy.collectedTitle"),
      body: t("privacyPolicy.collectedBody"),
    },
    {
      title: t("privacyPolicy.cameraTitle"),
      body: t("privacyPolicy.cameraBody"),
    },
    {
      title: t("privacyPolicy.purposeTitle"),
      body: t("privacyPolicy.purposeBody"),
    },
    {
      title: t("privacyPolicy.storageTitle"),
      body: t("privacyPolicy.storageBody"),
    },
  ];
  const deletionEmail = PRIVACY_DELETION_EMAIL;
  const deletionPhone = PRIVACY_DELETION_PHONE;
  const companyPhone = PRIVACY_COMPANY_PHONE_DISPLAY;
  const companyEmail = PRIVACY_COMPANY_EMAIL;
  const headingSx = {
    margin: "0 0 8px",
    fontSize: 18,
    lineHeight: 1.4,
    color: "var(--ops-heading)",
  } as const;

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100vh",
        backgroundColor: "var(--ops-canvas)",
        color: "var(--ops-text)",
        padding: { xs: "32px 16px 48px", sm: "48px 24px 64px" },
      }}
    >
      <Box sx={{ maxWidth: 860, margin: "0 auto" }}>
        <Box
          component="h1"
          sx={{
            margin: "0 0 12px",
            fontSize: { xs: 24, sm: 30 },
            lineHeight: 1.3,
            color: "var(--ops-heading)",
          }}
        >
          {t("privacyPolicy.title")}
        </Box>
        <Box
          component="p"
          sx={{ margin: "0 0 32px", fontSize: 16, lineHeight: 1.6 }}
        >
          {t("privacyPolicy.intro")}
        </Box>

        {sections.map((section) => (
          <Box key={section.title} sx={{ marginBottom: 24 }}>
            <Box component="h2" sx={headingSx}>
              {section.title}
            </Box>
            <Box
              component="p"
              sx={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}
            >
              {section.body}
            </Box>
          </Box>
        ))}

        <Box sx={{ marginBottom: 24 }}>
          <Box component="h2" sx={headingSx}>
            {t("privacyPolicy.deletionTitle")}
          </Box>
          <Box component="p" sx={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>
            {t("privacyPolicy.deletionBody")}{" "}
            <Link
              to={"mailto:" + deletionEmail}
              style={{ color: "var(--ops-link)" }}
            >
              {deletionEmail}
            </Link>{" "}
            {t("privacyPolicy.deletionOr")}{" "}
            <Link
              to={"tel:" + deletionPhone}
              style={{ color: "var(--ops-link)" }}
            >
              {deletionPhone}
            </Link>
            .
          </Box>
        </Box>

        <Box
          sx={{
            marginBottom: 32,
            padding: "20px 24px",
            borderRadius: "var(--ops-radius-card, 12px)",
            border: "1px solid var(--ops-line)",
            backgroundColor: "var(--ops-surface)",
          }}
        >
          <Box component="h2" sx={headingSx}>
            {t("privacyPolicy.companyTitle")}
          </Box>
          <Box
            component="p"
            sx={{
              margin: "0 0 4px",
              fontSize: 15,
              fontWeight: 700,
              lineHeight: 1.6,
            }}
          >
            {t("privacyPolicy.companyName")}
          </Box>
          <Box
            component="p"
            sx={{ margin: "0 0 4px", fontSize: 15, lineHeight: 1.65 }}
          >
            {t("privacyPolicy.address")}
          </Box>
          <Box
            component="p"
            sx={{ margin: "0 0 4px", fontSize: 15, lineHeight: 1.65 }}
          >
            {t("privacyPolicy.phoneLabel")}:{" "}
            <Link
              to={"tel:" + PRIVACY_COMPANY_PHONE_TEL}
              style={{ color: "var(--ops-link)" }}
            >
              {companyPhone}
            </Link>
          </Box>
          <Box component="p" sx={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>
            {t("privacyPolicy.emailLabel")}:{" "}
            <Link
              to={"mailto:" + companyEmail}
              style={{ color: "var(--ops-link)" }}
            >
              {companyEmail}
            </Link>
          </Box>
        </Box>

        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px 24px",
            fontSize: 13,
            color: "var(--ops-muted)",
          }}
        >
          <Box component="span">{t("privacyPolicy.copyright")}</Box>
          <Link to={ROUTES.LOGIN} style={{ color: "var(--ops-link)" }}>
            {t("privacyPolicy.backToLogin")}
          </Link>
        </Box>
      </Box>
    </Box>
  );
}
