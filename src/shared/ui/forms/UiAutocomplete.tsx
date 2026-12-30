/**
 * UiAutocomplete — autocomplete cho form KHÔNG dùng react-hook-form.
 *
 * `UiFormAutocomplete` bọc sẵn `Controller` nên chỉ dùng được khi field nằm
 * trong một RHF form. Vài màn (modal xuất linh kiện bảo hành, modal tiếp nhận
 * xuất kho) giữ dòng chứng từ trong state thường vì mỗi dòng là một bản ghi
 * động thêm/bớt tại chỗ, không map được vào một `Path<T>` cố định — trước đây
 * chúng phải `import Autocomplete from "@mui/material/Autocomplete"` thẳng,
 * đúng thứ guard `ui:architecture` chặn.
 *
 * Cùng dáng và cùng hành vi so khớp option (`isOptionEqualToValue` theo
 * `value`) với `UiFormAutocomplete` để hai lối vào không lệch nhau về giao diện.
 */
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import ListSubheader from "@mui/material/ListSubheader";
import TextField from "@mui/material/TextField";
import type { SxProps, Theme } from "@mui/material/styles";
import { useT } from "@/shared/i18n/useT";
import type { UiAutocompleteOption } from "./UiFormAutocomplete";
import { OPTION_LIST_MAX_HEIGHT, useOptionWindow } from "./option-window";

/**
 * Lọc mặc định của MUI, gọi tay để CẮT bớt kết quả trước khi dựng. Giữ nguyên
 * cách so khớp cũ (không dấu, không phân biệt hoa thường) — chỗ này chỉ thêm
 * bước cắt, không đổi luật tìm.
 */
const filterByLabel = createFilterOptions<UiAutocompleteOption>();

/** Cột thẳng hàng giữa tiêu đề và mọi dòng của menu có `columns`. */
const TWO_COLUMN_TEMPLATE = "minmax(96px, 34%) minmax(0, 1fr)";
const COLUMN_MENU_MIN_WIDTH = 340;

/**
 * Sentinel của dòng "+ Thêm mới" — không phải giá trị thật, chỉ để nhận diện
 * lúc chọn rồi chặn không cho lọt ra `onChange`. Chuỗi cố ý dài/lạ để không bao
 * giờ trùng value thật (thường là UUID). Cùng quy ước với UiFormAutocomplete.
 */
const ADD_NEW_OPTION_VALUE = "__ui_autocomplete_add_new__";

interface UiAutocompleteBaseProps {
  options: UiAutocompleteOption[];
  label?: ReactNode;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  /** Hide the clear icon (e.g. while the filter's default value is selected). */
  disableClearable?: boolean;
  /** Mặc định true. */
  fullWidth?: boolean;
  error?: boolean;
  helperText?: ReactNode;
  /** Đang tải danh sách option (hiện spinner của MUI trong ô). */
  loading?: boolean;
  /** Người dùng gõ để lọc từ xa — nhận chuỗi đang gõ. */
  onInputChange?: (keyword: string) => void;
  /**
   * `"local"` (mặc định) lọc option bằng nhãn như cũ.
   * `"server"` bỏ lọc tại client vì danh sách đã được server lọc.
   */
  filterMode?: "local" | "server";
  /** Chuỗi hiện khi không option nào khớp. */
  noOptionsText?: ReactNode;
  /**
   * Có truyền thì thêm một dòng đặc biệt ở CUỐI danh sách (mặc định
   * "+ Thêm mới"). Chọn dòng đó KHÔNG gọi `onChange` — chỉ gọi `onAddNew()`,
   * dùng cho case tạo nhanh một bản ghi danh mục ngay trong dropdown.
   */
  onAddNew?: () => void;
  addNewLabel?: string;
  /**
   * Tiêu đề cột (vd ["Mã nhóm", "Tên nhóm"]): menu thành bảng `label` | `description`, tìm
   * được theo cả hai cột; ô đã chọn hiện "label · description". Cùng mẫu với `UiSelect.columns`.
   * Từ cột thứ ba lấy ở `option.cells`, khi đó khai kèm `columnTemplate` và `menuMinWidth`.
   */
  columns?: readonly [string, string, ...string[]];
  /** `grid-template-columns` của menu nhiều hơn hai cột. */
  columnTemplate?: string;
  /** Bề rộng (px) của bảng trong menu; màn hẹp hơn thì menu cuộn ngang. */
  menuMinWidth?: number;
  /** Ô đã chọn chỉ hiện `label` vì cột thứ hai đã có ô riêng trên form. */
  labelOnly?: boolean;
  /** Nhãn luôn nằm trên viền kể cả khi ô trống, để thẳng hàng với các ô khác của form. */
  shrinkLabel?: boolean;
  id?: string;
  sx?: SxProps<Theme>;
  /** Optional screen-scoped class for the dropdown portal surface. */
  menuClassName?: string;
  /** Dùng khi ô không có `label` hiển thị (bộ lọc trên thanh công cụ). */
  "aria-label"?: string;
  "data-testid"?: string;
}

/** Chọn một giá trị — xoá ô trả về `null`. */
interface UiAutocompleteSingleProps extends UiAutocompleteBaseProps {
  multiple?: false;
  /**
   * Cho gõ giá trị ngoài danh sách: chữ trong ô do màn hình giữ. Chọn một dòng thì vẫn gọi
   * `onChange`, màn hình tự đặt lại chữ theo dòng đó.
   */
  freeText?: {
    value: string;
    onChange: (text: string) => void;
    maxLength?: number;
  };
  /** Giá trị đang chọn — scalar, so khớp với `option.value`. */
  value: string | number | null;
  onChange: (value: string | number | null) => void;
}

/** Chọn nhiều giá trị — mỗi lựa chọn là một chip, giá trị là mảng. */
interface UiAutocompleteMultiProps extends UiAutocompleteBaseProps {
  multiple: true;
  freeText?: undefined;
  value: Array<string | number>;
  onChange: (value: Array<string | number>) => void;
}

export type UiAutocompleteProps =
  | UiAutocompleteSingleProps
  | UiAutocompleteMultiProps;

export function UiAutocomplete({
  options,
  value,
  onChange,
  multiple = false,
  label,
  placeholder,
  required = false,
  disabled = false,
  disableClearable = false,
  fullWidth = true,
  error = false,
  helperText,
  loading = false,
  onInputChange,
  filterMode = "local",
  noOptionsText,
  onAddNew,
  addNewLabel,
  columns,
  columnTemplate = TWO_COLUMN_TEMPLATE,
  menuMinWidth = COLUMN_MENU_MIN_WIDTH,
  labelOnly = false,
  shrinkLabel,
  freeText,
  id,
  sx,
  menuClassName,
  "aria-label": ariaLabel,
  "data-testid": dataTestId,
}: UiAutocompleteProps) {
  const t = useT();
  const columnGrid = {
    display: "grid",
    gridTemplateColumns: columnTemplate,
    columnGap: "12px",
  } as const;
  // Hai cột co theo menu; nhiều cột giữ bề rộng bảng và cuộn ngang.
  const tableSx =
    columns && columns.length > 2 ? { minWidth: menuMinWidth } : undefined;
  // Từ khoá đang gõ chỉ dùng để ĐẶT LẠI cửa sổ dựng (gõ tiếp = danh sách khác,
  // phải quay về đầu). Việc lọc vẫn do MUI quyết định trong `filterOptions`,
  // nên không kiểm soát `inputValue` để khỏi phá hành vi "mở lại thì hiện đủ
  // danh sách" của option đang chọn.
  const [typed, setTyped] = useState("");
  const listWindow = useOptionWindow(options.length, typed);
  /**
   * PHẢI memo hoá ở nhánh multiple: MUI so `value` bằng identity, và mảng mới ở
   * mỗi lần render làm nó tưởng lựa chọn vừa đổi — hiệu ứng `resetInputValue`
   * chạy theo và XOÁ SẠCH chữ đang gõ (ở chế độ nhiều lựa chọn nó luôn đặt ô
   * nhập về rỗng). Triệu chứng: gõ tìm trong ô chọn-nhiều thì ô luôn trống và
   * danh sách không bao giờ được lọc.
   *
   * Nhánh chọn-một cũng vậy khi danh sách do server lọc: mỗi lượt tìm trả về
   * object mới cho cùng một lựa chọn. Cùng value và label thì giữ object cũ.
   */
  const matched = useMemo(
    () =>
      multiple
        ? options.filter((option) =>
            ((value as Array<string | number> | null) ?? []).includes(
              option.value,
            ),
          )
        : (options.find((option) => option.value === value) ?? null),
    [multiple, options, value],
  );
  const [kept, setKept] = useState(matched);
  const unchanged =
    matched !== null &&
    kept !== null &&
    !Array.isArray(matched) &&
    !Array.isArray(kept) &&
    matched.value === kept.value &&
    matched.label === kept.label &&
    matched.description === kept.description;
  if (matched !== kept && !unchanged) setKept(matched);
  const selected = unchanged ? kept : matched;
  const optionsWithAddNew = onAddNew
    ? [
        ...options,
        {
          value: ADD_NEW_OPTION_VALUE,
          label: addNewLabel ?? t("shared.form.addNew"),
        },
      ]
    : options;

  return (
    <Autocomplete
      id={id}
      size="small"
      fullWidth={fullWidth}
      sx={sx}
      options={optionsWithAddNew}
      disabled={disabled}
      disableClearable={disableClearable}
      loading={loading}
      value={selected}
      multiple={multiple}
      {...(freeText
        ? {
            freeSolo: true,
            forcePopupIcon: true,
            inputValue: freeText.value,
          }
        : {})}
      onChange={(_event, next) => {
        // Enter khi chưa chọn dòng nào: chữ đã gõ nằm sẵn trong freeText.
        if (typeof next === "string") return;
        if (multiple) {
          const picked = (next as UiAutocompleteOption[]) ?? [];
          // Dòng "+ Thêm mới" không phải giá trị thật — lọc bỏ trước khi trả ra.
          if (picked.some((option) => option.value === ADD_NEW_OPTION_VALUE)) {
            onAddNew?.();
          }
          (onChange as (value: Array<string | number>) => void)(
            picked
              .filter((option) => option.value !== ADD_NEW_OPTION_VALUE)
              .map((option) => option.value),
          );

          return;
        }
        const single = next as UiAutocompleteOption | null;
        if (single?.value === ADD_NEW_OPTION_VALUE) {
          onAddNew?.();

          return;
        }
        (onChange as (value: string | number | null) => void)(
          single?.value ?? null,
        );
      }}
      onInputChange={(_event, keyword, reason) => {
        setTyped(keyword);
        // Chỉ báo khi NGƯỜI DÙNG gõ. MUI còn bắn sự kiện này lúc `reset` và lúc
        // chọn xong option — chuyển tiếp cả hai sẽ ghi đè từ khoá tìm kiếm bằng
        // nhãn vừa chọn rồi gọi lại API một lượt thừa.
        if (reason === "input") onInputChange?.(keyword);
        if (reason === "input" || reason === "clear")
          freeText?.onChange(keyword);
      }}
      /*
       * Danh mục thật (SKU, đại lý) tới vài nghìn dòng. Dựng hết một lượt thì
       * cú bấm mở menu treo cả giây, trong khi hộp chỉ cao 5 dòng — cắt còn
       * `listWindow.limit` dòng, cuộn tới đáy mới dựng thêm một nhịp.
       */
      filterOptions={(all, state) => {
        const matched =
          filterMode === "server" ? all : filterByLabel(all, state);
        const rows = matched.filter(
          (option) => option.value !== ADD_NEW_OPTION_VALUE,
        );
        const addNewRow = matched.find(
          (option) => option.value === ADD_NEW_OPTION_VALUE,
        );
        const sliced = rows.slice(0, listWindow.limit);
        // "+ Thêm mới" luôn là dòng CUỐI và không bao giờ bị cắt mất: nó là lối
        // thoát khi tìm không ra, đúng lúc danh sách bị cắt nhất.
        return addNewRow ? [...sliced, addNewRow] : sliced;
      }}
      slotProps={{
        paper: { className: menuClassName },
        listbox: {
          onScroll: listWindow.onListScroll,
          sx: {
            maxHeight: OPTION_LIST_MAX_HEIGHT + (columns ? 40 : 0),
            ...(columns ? { pt: 0 } : {}),
          },
        },
        // Menu hai cột được rộng hơn ô để tên không bị ép xuống nhiều dòng.
        ...(columns
          ? {
              popper: {
                placement: "bottom-start" as const,
                sx: {
                  minWidth: `min(${menuMinWidth}px, calc(100vw - 16px))`,
                },
              },
            }
          : {}),
      }}
      {...(columns
        ? {
            groupBy: () => "",
            renderGroup: (group) => (
              <Box component="li" key={group.key} sx={tableSx}>
                <ListSubheader
                  component="div"
                  aria-hidden="true"
                  sx={{
                    ...columnGrid,
                    px: 2,
                    py: 1,
                    lineHeight: "20px",
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--ops-heading, #12344b)",
                    // Xám, để không lẫn với dòng đang chọn (nền --ops-pale).
                    backgroundColor:
                      "color-mix(in srgb, var(--ops-muted, #627c8e) 16%, var(--ops-surface, #fff))",
                  }}
                >
                  {columns.map((column) => (
                    <span key={column}>{column}</span>
                  ))}
                </ListSubheader>
                <Box component="ul" sx={{ p: 0, m: 0 }}>
                  {group.children}
                </Box>
              </Box>
            ),
          }
        : {})}
      getOptionLabel={(option) =>
        typeof option === "string"
          ? option
          : columns && !labelOnly && option.description
            ? `${option.label} · ${option.description}`
            : option.label
      }
      getOptionKey={(option) =>
        typeof option === "string" ? option : option.value
      }
      getOptionDisabled={(option) => Boolean(option.disabled)}
      isOptionEqualToValue={(option, valueOption) =>
        typeof valueOption !== "string" && option.value === valueOption.value
      }
      noOptionsText={noOptionsText ?? t("shared.form.noOptions")}
      // MUI mặc định "Clear"/"Open"/"Close" — đó là tooltip VÀ aria-label của
      // nút × / ▾ ngay trên ô lọc, tức chữ tiếng Anh giữa màn tiếng Việt. Nút ×
      // là lối "xoá bộ lọc" duy nhất của ô gõ-để-tìm nên nhãn của nó phải đọc
      // được.
      clearText={t("shared.form.autocompleteClear")}
      openText={t("shared.form.autocompleteOpen")}
      closeText={t("shared.form.autocompleteClose")}
      renderOption={(optionProps, option) => {
        const { key, ...rest } = optionProps;
        if (option.value === ADD_NEW_OPTION_VALUE) {
          return (
            <Box
              component="li"
              key={key}
              {...rest}
              sx={{
                color: "primary.main",
                fontWeight: 600,
                gap: 0.75,
                borderTop: "1px solid",
                borderColor: "divider",
              }}
            >
              <i className="fi fi-rr-plus" aria-hidden="true" />
              {option.label}
            </Box>
          );
        }
        if (columns) {
          return (
            // Đặt inline để thắng display:flex của MUI cho mục trong danh sách.
            <li
              key={key}
              {...rest}
              style={{ ...columnGrid, padding: "8px 16px" }}
            >
              <strong>{option.label}</strong>
              <span style={{ paddingLeft: (option.depth ?? 0) * 18 }}>
                {option.description}
              </span>
              {option.cells?.map((cell, index) => (
                <span key={index}>{cell}</span>
              ))}
            </li>
          );
        }
        return (
          <li key={key} {...rest}>
            {option.label}
          </li>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          // Ô nhập LUÔN lấp đầy khung Autocomplete: bề rộng do root quyết
          // (fullWidth hoặc sx), không để TextField co theo nội dung.
          fullWidth
          label={label}
          required={required}
          placeholder={placeholder}
          error={error}
          helperText={helperText}
          slotProps={{
            ...params.slotProps,
            ...(shrinkLabel
              ? {
                  inputLabel: { ...params.slotProps?.inputLabel, shrink: true },
                }
              : {}),
            htmlInput: {
              ...params.slotProps?.htmlInput,
              ...(freeText?.maxLength ? { maxLength: freeText.maxLength } : {}),
              ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
              ...(dataTestId ? { "data-testid": dataTestId } : {}),
            },
          }}
        />
      )}
    />
  );
}
