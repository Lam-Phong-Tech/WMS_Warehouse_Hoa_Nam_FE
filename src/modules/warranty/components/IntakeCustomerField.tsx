import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { UiAutocomplete } from "@/shared/ui";
import { useCopy } from "@/shared/i18n/useCopy";
import { useT } from "@/shared/i18n/useT";
import {
  searchIntakeCustomers,
  type IntakeCustomer,
} from "@/modules/warranty/services/warranty-intake.service";
import "@/modules/inbound/components/inbound-supplier-fields.css";

const SEARCH_DEBOUNCE_MS = 300;

/** Ô "Tên khách gửi": bấm vào hiện bảng khách hàng, vẫn gõ được tên khách lẻ ngoài danh mục. */
export function IntakeCustomerField({
  name,
  customerId,
  onNameChange,
  onPick,
  disabled,
  error,
}: {
  name: string;
  customerId: string | null;
  onNameChange: (name: string) => void;
  onPick: (customer: IntakeCustomer) => void;
  disabled?: boolean;
  error?: string;
}) {
  const t = useT();
  const copy = useCopy();
  // Chỉ có từ khóa khi đang gõ; chọn xong hoặc mở lại thì hiện cả danh sách.
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSearch(keyword.trim()),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const query = useQuery({
    queryKey: ["warranty", "intake-customers", search],
    queryFn: ({ signal }) => searchIntakeCustomers(search, signal),
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
  const customers = query.data ?? [];
  const typed = keyword.trim();
  const walkIn =
    typed &&
    !customers.some((row) => row.name.toLowerCase() === typed.toLowerCase());
  const useTyped = copy(
    `Dùng tên “${typed}” cho khách lẻ`,
    `Use “${typed}” as a walk-in customer`,
  );
  const settled = !query.isFetching && search === typed;

  return (
    <UiAutocomplete
      required
      label={t("warranty.intake.customerName")}
      placeholder={copy(
        "Chọn khách hàng hoặc gõ tên",
        "Pick a customer or type a name",
      )}
      value={customerId}
      freeText={{ value: name, onChange: onNameChange, maxLength: 200 }}
      onChange={(id) => {
        const customer = customers.find((row) => row.id === id);
        if (customer) onPick(customer);
        setKeyword("");
      }}
      onInputChange={setKeyword}
      options={customers.map((row) => ({
        value: row.id,
        label: row.code,
        description: row.name,
        cells: [row.phone ?? "", row.address ?? ""],
      }))}
      columns={[
        copy("Mã khách", "Code"),
        copy("Tên khách hàng", "Customer name"),
        copy("Điện thoại", "Phone"),
        copy("Địa chỉ", "Address"),
      ]}
      columnTemplate="96px minmax(150px, 1.2fr) 104px minmax(180px, 1.6fr)"
      menuMinWidth={660}
      menuClassName="hn-supplier-menu"
      labelOnly
      filterMode="server"
      loading={query.isFetching}
      {...(walkIn
        ? {
            onAddNew: () => setKeyword(""),
            addNewLabel:
              settled && !customers.length
                ? `${copy("Không có khách này trong danh sách.", "This customer is not in the list.")} ${useTyped}`
                : useTyped,
          }
        : {})}
      disabled={disabled}
      error={Boolean(error)}
      helperText={error}
    />
  );
}
