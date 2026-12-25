# Quy cách bộ lọc và bảng danh sách theo MST-01 (SKU)

Nguồn chuẩn: `src/modules/master-data/pages/sku-list.css` và `ApiMasterScreens.tsx` trên trang Danh sách SKU. Áp dụng cho vùng bộ lọc và bảng của `CatalogMasterScreen` (cả 5 tab); giữ nguyên tên cột, nội dung, API và quyền thao tác riêng của Danh mục sản phẩm.

## Bộ lọc

- Một hàng điều khiển nằm trực tiếp trên bảng, khoảng cách giữa các ô `12px`; không có thẻ bao có viền, tiêu đề bộ lọc hoặc dải chip nhắc lại điều kiện đã chọn.
- Ô tìm kiếm rộng hơn ô chọn, tự lọc khi nhập. Ô chọn hiển thị tên trường và giá trị ngay trong ô, ví dụ `Trạng thái: Tất cả`; không đặt nhãn ở hàng phía trên.
- **Màu và kiểu chữ trong ô lọc (chốt 19/12/2026 theo mockup `Hoa_Nam_UIUX_V2/nhap_kho/luong_nhap_kho_misa.html`):**
  - Tên bộ lọc kèm dấu hai chấm (`Trạng thái:`) màu `--ops-muted` (#627C8E), đậm **400**.
  - Giá trị đang chọn (`Tất cả`, `Nháp`…) màu `--ops-text` (#12344B), đậm **500**, cách tên `6px`. Giá trị mặc định `Tất cả` vẫn hiện như một giá trị, không làm mờ như placeholder.
  - Chữ 14px/22px, Inter như phần còn lại của trang; không viết hoa, không in nghiêng.
  - Gợi ý trong ô tìm kiếm và biểu tượng kính lúp màu `--ops-muted`; chữ người dùng gõ màu `--ops-text`.
  - Menu mở ra chỉ liệt kê giá trị (`Tất cả`, `Nháp`…), **không** lặp tên bộ lọc ở từng mục.
  - **Vùng mở bằng nút `Bộ lọc`** (sắp xếp, từ ngày, đến ngày…) theo đúng quy tắc trên: **không** có hộp trắng có viền bao ngoài, không nhãn rời bên ngoài ô (`Từ ngày` đặt trong ô: `Từ ngày: Chọn ngày`). Các ô cao 48px, cùng viền `--ops-line`, bo `6px`, nền `--ops-surface`, cách nhau `12px`, như hàng lọc chính. Ô ngày dùng `UiVuexyDateField` với `filterLabel`; khi chưa chọn, chữ `Chọn ngày` mờ như gợi ý.
  - Cách làm: dùng `UiSelect` với prop `filterLabel="Trạng thái"` và để `options` chỉ chứa giá trị. Không ghép chuỗi `Trạng thái: ${label}` vào nhãn option (cách cũ làm cả ô một màu, menu lặp tên). Khi sửa một màn có bộ lọc kiểu cũ, chuyển sang `filterLabel`.
- **Không lặp lựa chọn trong menu:** khi đóng, ô lọc vẫn hiển thị `Tên bộ lọc: Tất cả`. Khi mở, chỉ có **một** mục tương ứng; không thêm dòng placeholder trùng với lựa chọn đã có trong `options` (kể cả khi giá trị là `""` hoặc sentinel như `ALL`). Placeholder dùng để hiển thị khi chưa chọn, không phải lý do để sinh thêm một lựa chọn trùng.
- Khi sửa bộ lọc dùng chung, kiểm tra dropdown thường và dropdown có tìm kiếm, giao diện sáng/tối; chọn một giá trị rồi chọn lại `Tất cả` phải trả đúng giá trị bỏ lọc của màn hình. Không để mất khả năng bỏ lọc hoặc tạo hai mục cùng giá trị rỗng.
- Điều khiển cao `48px`, nền `--ops-surface`, viền `--ops-line`, bo `--ops-radius-control` (`6px`); focus dùng `--ops-link` với quầng màu link 13%. Mọi thay đổi bộ lọc được áp dụng tự động; không cần nút `Áp dụng`. Nút `Xóa lọc` chỉ xuất hiện khi có điều kiện lọc.
- Menu dropdown mở ra **rộng bằng đúng ô chọn**, giống hành vi popper của ô gõ-để-tìm; nhãn dài hơn ô thì xuống dòng trong lòng menu, không làm menu tràn ra ngoài ô.
- Khi container hẹp, các ô xuống hàng; ô tìm kiếm chiếm trọn hàng đầu. Không làm trang tràn ngang vì bộ lọc.
- Riêng Danh sách SKU: khi ghim mở sidebar trên desktop, chuyển ô `MISA` vào vùng mở bằng nút `Bộ lọc`; hàng chính giữ tìm kiếm, loại hàng, trạng thái và các nút lọc. Khi thu sidebar hoặc dùng menu dạng lớp phủ trên mobile, giữ `MISA` ở hàng chính. Chuyển trạng thái sidebar phải giữ nguyên giá trị lọc, chỉ render một ô `MISA`. (17/12/2026: ô `MISA` thay ô `Thông tin` theo kế hoạch liên kết MISA AMIS; ô `Thông tin` chỉ còn hiện trong vùng `Bộ lọc` khi đến từ link "SKU chờ hoàn thiện" của Dashboard, để bỏ lọc được.)

## Bảng

**Chốt màu chữ đầu bảng sáng:** `--ops-heading` (**#003B63**) trên nền `--ops-table-header` (**#D2EDF7**), đậm **800**, 16/24px; tương phản tối thiểu **7:1**. Tiêu đề cột số thứ tự là **`#`** (thay cho `STT`); `#` và mọi nhãn cột, kể cả chữ bên trong nút sắp xếp, dùng cùng màu đậm. Không dùng màu xám/muted hoặc giảm opacity; hover/focus/sort không làm nhãn nhạt đi. Chỉ icon sắp xếp được đổi màu để báo trạng thái. Khai màu qua token để giữ đúng dark mode.

| Thành phần         | Quy cách từ SKU                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Thẻ bảng           | Viền `--ops-line`, bo `--ops-radius-card` (`8px`), nền `--ops-surface`; không có đệm trong bao quanh đầu bảng.                                                                                         |
| Đầu bảng           | Nền `--ops-table-header` (`#d2edf7` ở light, nền tối semantic ở dark); chữ `--ops-heading`, cỡ `16px`, đậm `800`, cao dòng `24px`, viết hoa, giãn chữ `0.02em`. Không hard-code màu light trong trang. |
| Ô đầu và ô dữ liệu | Đệm dọc `12px`, ngang `18px`; hàng dữ liệu tối thiểu khoảng `68px` khi có biểu tượng `44px`; căn giữa theo chiều dọc; đường chia hàng `1px solid --ops-line`.                                          |
| Chữ dữ liệu        | `--ops-text`, cỡ `14px`, cao dòng `22px`, đậm `400`; mã chính `--ops-heading`, **Inter 15/22px, đậm 600** theo mã SKU render thực tế.                                                                  |
| Biểu tượng mã      | Nền `--ops-pale`, màu `--ops-link`, khung khoảng `44px`, cách mã `12px`.                                                                                                                               |
| Trạng thái         | Viên cao `24px`, bo `20px`, chữ `11px`, chấm `7px`; đang dùng: `--ops-success` trên `--ops-success-soft`; ngừng dùng: `--ops-muted` trên `--ops-pale`.                                                 |
| Rê chuột           | Nền hàng pha `55% --ops-pale` với `--ops-surface`; giữ focus bàn phím dễ thấy.                                                                                                                         |
| Trang hẹp          | Bảng có chiều rộng tối thiểu và được cuộn ngang hoặc chuyển thành card theo component hiện có; không ép chữ thành cột dọc.                                                                             |

**Mã chính — đối chiếu runtime ngày 04/11/2026:** `SKU-DEMO-003` ở Danh sách SKU có computed style **Inter, 15px, cao dòng 22px, đậm 600**. Cỡ 15px đến từ `.hn-sku-cell-text > :first-child`; `SkuLink` bên trong đặt đậm 600, dù phần tử bao có đậm 700. Đây là mẫu áp dụng cho mã SKU/mã phiếu ở các bảng được chỉnh sửa, gồm `WC-*` tại WAR-01, trên desktop và card mobile. Thay quy tắc mã chính 14/22px đậm 700 trước đây bằng số đo của chữ SKU thực tế; không đổi chữ dữ liệu thường 14/22px đậm 400. Tránh `<strong>`/`<b>` lồng trong nút mã có `font-weight` vì `bolder` có thể tạo chữ đậm 900; chữ mã phải kế thừa đúng một mức đậm. Mã có tương tác không gạch chân khi hover hoặc focus, không thay cỡ/độ đậm; giữ viền focus bàn phím rõ và hành vi mở chi tiết. Mã tương tác khi hover dùng `--ops-link` theo theme, đạt tương phản chữ tối thiểu 4.5:1 trên nền hàng. Kiểm tra computed style của chính chữ mã cùng hover/focus ở hai theme; chỉ xem selector hoặc phần tử bao chưa đủ.

### Viền bảng — phương án chốt 19/12/2026

Chỉ thêm viền; không đổi màu nền, chữ, khoảng cách đã quy định ở trên.

| Vị trí                                  | Quy cách                                                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Viền bao ngoài bảng (thẻ bảng)          | **Nét liền** `1px solid --ops-line`, bo `--ops-radius-card`.                                                                                   |
| Vạch chia cột trong **đầu bảng**        | **Nét liền** `1px`, màu `--ops-divider` pha 35% (`color-mix(in srgb, var(--ops-divider) 35%, transparent)`); không có vạch trước cột đầu tiên. |
| Vạch chia cột trong **thân bảng**       | **Nét đứt** `1px dashed`, màu `--ops-divider` pha 45%; thẳng hàng với vạch đầu bảng.                                                           |
| Đường ngang chia giữa các dòng nội dung | **Nét liền** `1px solid --ops-line` (không dùng nét đứt cho đường ngang).                                                                      |
| Giữa đầu bảng và nội dung               | Một dải **xanh** `2px solid --ops-link` (màu xanh theo bảng màu chung, đổi theo theme); không dùng màu xanh lá của MISA.                       |
| Dòng ghi chú / ô gộp nhiều cột          | Không vẽ vạch chia bên trong ô gộp.                                                                                                            |

Khai màu qua token như trên để đúng dark mode. Đang áp: Danh sách phiếu nhập (IN-01), Cấu hình kho (WH-01), Danh sách SKU và tab "Có trên MISA, chưa có SKU" (MST-01, 24/12/2026), Nhật ký hệ thống (AUDIT-01, 24/12/2026) cùng các bảng nhập trong form: Hàng tiền (phiếu nhập), Chiết khấu bán hàng và Đơn vị chuyển đổi (form SKU, 24/12/2026); bảng khác chuyển dần khi được sửa.

### Menu tiêu đề cột, ghim cột, cột Chức năng, dòng tổng — chốt 19/12/2026

- **Bấm vào ô tiêu đề** mở hộp trắng (bo `12px`, bóng `--ops-shadow-floating`): `Không sắp xếp` / `Tăng dần` / `Giảm dần` (chỉ khi cột sắp xếp được), vạch ngăn, rồi `Ghim cột` / `Bỏ ghim cột`. Mục đang áp dụng màu `--ops-link`, có dấu ✓ bên phải. Dùng `ColumnMenuTh` (`src/shared/components/data-display`). Bỏ kiểu bấm tiêu đề để xoay vòng sắp xếp trên bảng đã chuyển sang menu.
- **Ghim cột:** cột ghim dồn sang trái nhưng **giữ thứ tự gốc** của bảng giữa các cột ghim (bỏ ghim `Ngày hạch toán` rồi ghim lại thì nó vẫn đứng giữa `#` và `Số chứng từ`). Có icon ghim trước nhãn, dính khi cuộn ngang. **Không** vẽ bóng mép ở cột ghim trái; cột **Chức năng** ghim phải **có** bóng mép bên trái để thấy cột chạy bên dưới. Bỏ ghim thì cột về chỗ cũ.
- **Tiêu đề không có icon mũi tên lên/xuống** sắp xếp; chiều sắp xếp đang áp dụng xem bằng dấu ✓ trong menu.
- **Không tô màu riêng cho từng cột** (vd. TK Nợ/TK Có nền xanh lá như MISA): mọi cột cùng nền với bảng. Lựa chọn lưu theo trình duyệt (localStorage). Dùng `usePinnedColumns` + `usePinnedOffsets`.
- **Mặc định ghim:** `#`, `Ngày hạch toán`, `Số chứng từ` (người dùng bỏ ghim được). Cột **Chức năng** luôn ghim phải, tiêu đề ghi `Chức năng`, không có menu.
- **Cột Chức năng:** nút chữ `Xem` (mở phiếu) + nút `▾` mở menu chức năng khác. Menu chỉ liệt kê việc **đã làm được** và người dùng **có quyền**; không đặt mục chưa có chức năng.
- **Bảng hẹp thì cuộn ngang, không ép chữ:** `table-layout: auto`, tiêu đề `white-space: nowrap`, bề rộng tối thiểu từng cột khai **một lần** ở cuối file CSS của màn (không khai lại trong container query).
- **Danh sách vừa một màn hình** (chốt 19/12/2026): trên máy tính (cửa sổ từ 768×600), tiêu đề trang sát lên trên (lề trên 12px), tiêu đề + bộ lọc + đầu bảng + dòng tổng + phân trang cùng nằm trong một màn hình; **chỉ thân bảng cuộn**, trong bảng. Đầu bảng dính trên, dòng tổng dính dưới. Màn thấp/hẹp hơn thì trang cuộn tự nhiên. Cách làm: đo chiều cao còn lại của `main` như `useFitPageToViewport` ở IN-01 rồi cho vùng bảng `flex: 1; overflow: auto`.
- **Dòng tổng cuối bảng:** chỉ hiện tổng tiền của các phiếu đang hiển thị, chữ `Tổng` ở cột đầu; chỉ hiện khi người xem thấy cột Tổng tiền.

Các cột của mỗi bảng phải có kế hoạch chiều rộng đầy đủ, tổng tỷ lệ bằng `100%`. Cột không khai độ rộng sẽ nhận phần dư và tạo khoảng trắng lớn giữa các cột, như trường hợp `Tên hãng` trên tab Hãng.

### Cột có sắp xếp và bảng dùng component chung

- Với `ResponsiveDataTable`, truyền quy cách đầu bảng qua `headerCellStyle` để cả ô thường và `SortableTh` nhận cùng font, màu và nền. Dùng `backgroundColor: "var(--ops-table-header)"` và `backgroundImage: "none"`; lớp gradient mặc định có thể làm riêng cột sắp xếp bị đậm hơn. Không dùng màu light cố định vì sẽ sai tương phản ở dark mode.
- Nút sắp xếp bên trong `th` phải kế thừa `color`, `font`, `text-transform` và `letter-spacing`. CSS `thead th` đơn thuần không ghi đè được style trực tiếp của ô sắp xếp.
- Đối chiếu ô thường, ô sắp xếp và đầu bảng khi cuộn: nền phải liên tục, nhãn cùng màu và độ đậm ở cả hai theme.

Danh mục sản phẩm (25/12/2026): bảng của cả 7 tab dùng nguyên khung bảng Phiếu nhập kho (`inbound-list.css`, `CatalogMasterTable.tsx`): menu tiêu đề cột, ghim cột (nhớ riêng từng tab, mặc định ghim `#` và mã), cột `Chức năng` ghim phải, danh sách vừa một màn hình. Mỗi tab vẫn giữ cột Hãng, MISA khi cần.

## Phân trang

- Chân bảng có viền trên `1px solid --ops-line` và đệm `14px 16px`.
- Thông tin `Hiển thị ...` và ô chọn số dòng/trang nằm trong cùng một nhóm bên trái, cách nhau `14px`; các nút chuyển trang nằm bên phải.
- Ô chọn số dòng hiển thị **`N / trang`** ngay trong ô (ví dụ `10 / trang`, tiếng Anh `10 / page`) như Danh sách SKU; không đặt thêm nhãn `Số dòng/trang` bên ngoài và không chỉ hiển thị số trần. Dùng `UiSelect` và bản dịch `shared.table.perPage`; giữ tên truy cập qua `aria-label` (`shared.table.rowsPerPageAria`). Áp dụng cả bảng báo cáo, giữ nguyên các mức số dòng và hành vi đổi trang của từng màn.
- **Toàn bộ lựa chọn số dòng/trang phải nằm trên một dòng**, kể cả lựa chọn chưa chọn trong menu mở và cả tiếng Việt/Anh/Trung. Dùng `UiSelect kind="page-size"`; thành phần này giữ độ rộng tối thiểu theo nhãn dài nhất và không cho menu xuống dòng. Không áp dụng kiểu xuống dòng của bộ lọc thông thường cho phân trang. `UiPagination`, `TopPagination` và `MvpPageSizeSelector` đều đi qua cùng thành phần. Chạy `npm run ui:page-sizes` (đã nằm trong `ui:guards`) để phát hiện bộ chọn chưa dùng quy tắc chung hoặc nhãn chưa dùng `shared.table.perPage`.
- Nhóm bên trái được phép xuống dòng khi hẹp; điều hướng vẫn tự dồn về phải.

### Đồng bộ dữ liệu nghiệp vụ

- Bảng nhập/xuất, tồn kho, tổng quan và báo cáo dùng chung luồng `useWarehouseRealtime` tại shell. Khi có thay đổi đã lưu thành công, làm mới các query đọc đang được sử dụng; bảng chưa mở được đánh dấu cũ để tải lại khi quay về.
- Giữ nguyên từ khóa, bộ lọc, cách sắp xếp, tab và trang hiện tại. Giữ dữ liệu đang có trong lúc tải ngầm, không phủ trạng thái tải toàn bảng ở mỗi sự kiện.
- Không ghi đè nội dung biểu mẫu hoặc phiên bản dữ liệu đã chụp khi bắt đầu sửa. Chi tiết báo cáo chỉ đọc dùng query riêng; nếu bản ghi không còn trong danh sách đã tải thành công, đóng chi tiết chỉ đọc thay vì tiếp tục hiển thị bản chụp cũ.
- Không dùng chuông thông báo làm nguồn duy nhất để đồng bộ bảng: tùy chọn thông báo và việc loại trừ người thao tác không được ngăn cập nhật dữ liệu. Khi kết nối trở lại hoặc quay về trang, tự đối chiếu dữ liệu; chu kỳ dự phòng chỉ chạy khi đang đăng nhập, trực tuyến và trang đang hiển thị.

## Nút mở chi tiết — chuẩn chung ngày 04/11/2026

Tuân thủ quy tắc độ tương phản/đường chia trong [chuẩn giao diện thống nhất](./DESIGN_FOUNDATIONS.md). Màu chữ và nền phải đổi cùng theme, kể cả hover/focus; không dùng màu light cố định cho đầu bảng hoặc nền mũi tên. Chạy `npm run test:ui-contrast` để kiểm tra hồi quy SKU trên hai theme.

- Cột cuối dành cho mở bản ghi không hiện tiêu đề “Thao tác”/“Chi tiết”; giữ ô `th` với `aria-label` để truy cập được.
- Bảng chưa chuyển sang khung IN-01: nút mở chi tiết chỉ hiện mũi tên phải `→` (Danh sách SKU đã đổi sang cột `Chức năng` với nút `Sửa`/`Xem`), không hiện chữ Xem/Mở hoặc icon mắt. Dùng `RowActionButton kind="view"`/`kind="detail"`, có nhãn truy cập và tooltip mô tả bản ghi.
- Nền trong suốt, màu `--ops-link`, hover nền `--ops-pale`; khung nút `40px`, vùng chạm `44px`, focus rõ. Cột chỉ một mũi tên nên gọn khoảng `64–96px`; giữ kế hoạch tổng độ rộng cột `100%`.
- Áp dụng tương tự cho card mobile và bảng trong drawer. Hành động sửa/xóa/in giữ biểu tượng nghiệp vụ riêng; cột dữ liệu nhật ký “Hành động” vẫn có tiêu đề.
