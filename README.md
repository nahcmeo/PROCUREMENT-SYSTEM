# Hệ Thống Quản Lý Mua Sắm Nội Bộ & Đánh Giá Nhà Cung Cấp

Ứng dụng web quản lý quy trình mua sắm nội bộ doanh nghiệp, hỗ trợ tạo và phê duyệt yêu cầu mua sắm (theo lô hoặc đơn lẻ), quản lý và đánh giá nhà cung cấp, theo dõi đơn hàng và các chỉ số KPI liên quan.

---

## Tổng quan dự án

Hệ thống được xây dựng theo kiến trúc **Client – Server** tách biệt:

- **Backend:** RESTful API xây dựng bằng **Spring Boot 3.3.5** (Java 17) kết nối cơ sở dữ liệu **MySQL** thông qua **Spring Data JPA / Hibernate**.
- **Frontend:** Ứng dụng SPA xây dựng bằng **React 18**, **TypeScript**, **Vite**, **Tailwind CSS** và **React Router**.

### Công nghệ sử dụng

| Thành phần | Công nghệ / Phiên bản |
| --- | --- |
| **Backend** | Java 17, Spring Boot 3.3.5, Spring Web, Spring Data JPA, Lombok |
| **Database** | MySQL 8.x (hoặc MariaDB qua XAMPP), H2 Database (cho unit/integration test) |
| **Frontend** | React 18.3, TypeScript 5.6, Vite 5.4, Tailwind CSS 3.4, Axios, Lucide React, React Router DOM 6 |
| **Build & Test** | Maven Wrapper (`mvnw` / `mvnw.cmd`), npm |

### Cấu trúc thư mục chính

```text
HeThongMuaSamNoiBo/
├── src/
│   ├── main/
│   │   ├── java/...          # Mã nguồn Backend (Controller, Service, Repository, Entity)
│   │   └── resources/
│   │       └── application.properties
│   └── test/                 # Integration & Unit tests (Spring Boot Test + H2)
├── frontend/
│   ├── src/                  # Mã nguồn Frontend (Pages, Components, Services, Utils)
│   ├── package.json
│   └── vite.config.*
├── pom.xml                   # Cấu hình Maven & dependencies
├── mvnw / mvnw.cmd           # Maven Wrapper
└── README.md
```

---

## Yêu cầu hệ thống

Trước khi cài đặt, hãy đảm bảo máy tính đã cài đặt:

- **Java Development Kit (JDK) 17** trở lên
- **Node.js 18+** và **npm**
- **MySQL Server** (hoặc **XAMPP** với dịch vụ MySQL chạy ở cổng `3306`)
- **Git**

---

## Hướng dẫn cài đặt & chạy dự án

### 1. Clone repository

```bash
git clone https://github.com/nahcmeo/PROCUREMENT-SYSTEM.git
cd PROCUREMENT-SYSTEM
```

### 2. Cấu hình cơ sở dữ liệu (MySQL)

1. Khởi động **MySQL** (ví dụ qua XAMPP Control Panel hoặc MySQL Service trên cổng `3306`).
2. Mặc định trong `src/main/resources/application.properties`:
   - URL: `jdbc:mysql://127.0.0.1:3306/he_thong_mua_sam_noi_bo?createDatabaseIfNotExist=true...`
   - Username: `root`
   - Password: *(để trống)*
   - Hibernate tự động tạo/cập nhật bảng (`spring.jpa.hibernate.ddl-auto=update`) và tự động tạo database `he_thong_mua_sam_noi_bo` nếu chưa tồn tại.
3. Nếu MySQL của bạn dùng tài khoản/mật khẩu khác, hãy cập nhật `spring.datasource.username` và `spring.datasource.password` trong `src/main/resources/application.properties`.

### 3. Chạy Backend (Spring Boot)

Tại thư mục gốc của dự án:

**Trên Windows (PowerShell / CMD):**
```powershell
.\mvnw.cmd spring-boot:run
```

**Trên macOS / Linux:**
```bash
./mvnw spring-boot:run
```

Backend sẽ khởi chạy tại: `http://localhost:8080`

### 4. Cài đặt & chạy Frontend (React + Vite)

Mở một terminal mới, di chuyển vào thư mục `frontend`:

```bash
cd frontend
npm install
npm run dev
```

Frontend sẽ khởi chạy ở chế độ phát triển (mặc định `http://localhost:5173`).

Để build bản production cho Frontend:
```bash
npm run build
```

---

## Chạy kiểm thử (Tests)

**Backend tests (JUnit / Spring Boot Test với H2 in-memory):**
```powershell
.\mvnw.cmd test
```

**Frontend tests:**
```bash
cd frontend
npm test
```
