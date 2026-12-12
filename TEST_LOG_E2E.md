# Test Log Kiểm Thử Luồng Nghiệp Vụ End-to-End (E2E Manual Test)

- **Ngày thực hiện:** 28/11/2026
- **Môi trường:** Localhost (`http://localhost:5173` + Spring Boot `http://localhost:8080`)
- **Tài khoản test:** `admin` (`NV001 - Quản Trị Viên Hệ Thống`, Phòng CNTT)
- **Dữ liệu test:** Phiếu `PR-20261128-013` (`PR-0013`) — `[TEST-E2E] Mua 2 màn hình Dell 27 inch cho phòng CNTT` (SL: 2, Đơn giá dự kiến: 5.000.000 đ, Tổng: 10.000.000 đ)

---

## 1. Kết quả thực thi từng bước quy trình

| Bước | Chức năng / Màn hình | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Đăng nhập (`/`) | Nhập `admin` / `123456`, bấm **Đăng nhập** | Đăng nhập thành công, điều hướng vào hệ thống | Chuyển sang `/tai-khoan`, 0 console errors | **PASS** |
| 2 | Tạo PR - Validation (`/yeu-cau-mua-sam`) | Bấm **Tạo yêu cầu**, để trống tiêu đề và bấm **Gửi yêu cầu phê duyệt** | Hiển thị thông báo lỗi bắt buộc nhập tiêu đề | Hiển thị `"Vui lòng nhập tiêu đề / nội dung yêu cầu mua sắm."` | **PASS** |
| 3 | Tạo PR - Hợp lệ (`/yeu-cau-mua-sam`) | Nhập tiêu đề, sản phẩm `Màn hình Dell 27 inch`, SL `2`, đơn giá `5000000`, gửi duyệt | Tạo phiếu thành công ở trạng thái `Chờ duyệt` | Tạo thành công `PR-20261128-013` (10.000.000 đ) | **PASS** |
| 4 | Phê duyệt PR (`/phe-duyet`) | Mở chi tiết `PR-20261128-013`, nhập ghi chú, bấm **Phê duyệt yêu cầu** → **Đồng ý phê duyệt** | Phiếu chuyển sang trạng thái đã duyệt (`DA_DUYET`) | Duyệt thành công (phiếu nằm trong hạn mức 53.000.000 đ) | **PASS** |
| 5 | Nhập báo giá (`/bao-gia`) | Bấm **Nhập báo giá**, chọn `PR-0013`, chọn NCC `An Phát`, nhập đơn giá `4800000`, bấm **Lưu báo giá** | Lưu báo giá `BG-0015` tổng `9.600.000 đ` | Lưu thành công, hiển thị trong danh sách báo giá | **PASS** |
| 6 | So sánh & Chọn NCC (`/so-sanh-bao-gia`) | Chọn `PR-0013`, kiểm tra chênh lệch (`-400.000 đ / -4.0%`), bấm **Chọn báo giá** → **Tạo đơn PO** | Chốt NCC trúng thầu và chuyển sang tạo đơn PO | Chốt `BG-0015` thành công; bấm **Tạo đơn PO** chỉ điều hướng sang `/don-mua-hang` (xem Bug #1) | **PASS (có lưu ý UX)** |
| 7 | Lập & Gửi PO (`/don-mua-hang`) | Bấm **Lập đơn mua hàng**, chọn `PR-0013`, bấm **Xác nhận phát hành PO**, sau đó bấm **Gửi NCC** | Tạo `PO-2026-0007` (`9.600.000 đ`) và chuyển trạng thái `Đã gửi NCC` | Tạo và gửi NCC thành công | **PASS** |
| 8 | Nghiệm thu PO (`/don-mua-hang`) | Bấm **Nghiệm thu** trên `PO-2026-0007` → **Nghiệm thu nhận đủ 100%** → **Lưu kết quả nghiệm thu** | Đơn hàng chuyển trạng thái `Đã nhận đủ` | Cập nhật thành công `Đã nhận đủ`, hiện nút **Đánh giá NCC** | **PASS** |
| 9 | Đánh giá NCC (`/xep-hang-ncc`) | Bấm **Đánh giá NCC** từ `PO-2026-0007` → giữ điểm mặc định → **Lưu kết quả chấm điểm** | Mở modal với NCC `An Phát` được chọn sẵn và lưu đánh giá | Lưu thành công | **PASS** |
| 10 | Báo cáo thống kê (`/bao-cao`) | Kiểm tra các KPI tổng hợp sau khi hoàn tất luồng | Số liệu PR duyệt (`7/13`), PO cam kết (`241.038.000 đ`), nghiệm thu (`3/7`) cập nhật đúng | Số liệu cập nhật tức thì, 0 console errors | **PASS** |

---

## 2. Danh sách lỗi / Bất cập phát hiện (Bug & UX Log)

| Mã | Mức độ | Màn hình | Mô tả vấn đề |
| :--- | :--- | :--- | :--- |
| **BUG-01** | Trung bình (UX/Flow) | So sánh báo giá (`/so-sanh-bao-gia`) | Sau khi chốt báo giá và bấm nút **Tạo đơn PO**, hệ thống chỉ chuyển hướng sang `/don-mua-hang` mà không tự động tạo PO hay mở sẵn modal **Lập đơn mua hàng** với `PR-0013` được chọn trước. | **Đã sửa & xác nhận:** Truyền `?createPrId=...` sang `PurchaseOrdersPage` để tự động mở modal và chọn sẵn phiếu vừa chốt. |
| **BUG-02** | Thấp (UI/Consistency) | Nhiều màn hình | Định dạng mã phiếu PR không đồng nhất: `/yeu-cau-mua-sam` và `/phe-duyet` hiển thị `PR-20261128-013`, trong khi `/bao-gia`, `/so-sanh-bao-gia` và `/don-mua-hang` hiển thị `PR-0013`. | **Đã sửa & xác nhận:** Chuẩn hóa qua helper `formatPRCode` (`PR-YYYYMMDD-NNN`) trên tất cả các màn hình. |
| **BUG-03** | Thấp (UI) | Yêu cầu mua sắm (`/yeu-cau-mua-sam`) | Bộ lọc **Lọc theo người tạo** hiển thị 2 tùy chọn trùng tên `"Nguyễn Văn An"` (không kèm mã nhân viên `NV002` / `NV006` nên không phân biệt được). | **Đã sửa & xác nhận:** Hiển thị kèm mã nhân viên `(NV002)`, `(NV006)` trong dropdown lọc. |
| **BUG-04** | Thấp (Logic/Data) | Báo cáo thống kê (`/bao-cao`) | KPI **Tỷ lệ nghiệm thu hoàn tất** đang hiển thị `3 / 7 đơn (43%)` — vẫn tính cả đơn đã hủy (`PO-2026-0003`) vào mẫu số tổng đơn hàng. (Ghi chú: `Phòng CNTT` đã được hệ thống gộp chuẩn hóa vào `Phòng IT` trong báo cáo). | **Đã sửa & xác nhận:** Loại trừ đơn `DA_HUY` khỏi mẫu số `totalPOCount` (`3 / 6 đơn (50%)`). |
