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
- **Node.js 18+ tải node JS về** và **npm cái này tí nó tự tải ở bước**
- **MySQL Server** (hoặc **XAMPP** với dịch vụ MySQL chạy ở cổng `3306`)
- **Git**

---

## Hướng dẫn cài đặt & chạy dự án

### 1. Clone repo
```bash
git clone https://github.com/nahcmeo/PROCUREMENT-SYSTEM.git
cd PROCUREMENT-SYSTEM
```

### 2. Database (MySQL)
- Bật MySQL và Apache trên cổng `3306` (XAMPP hoặc MySQL Service).

### 3. Chạy Backend (Vào thu mục dự án ấn chuột phải xong có mục OPEN TERMINAL, mở 2 cửa sổ terminal 1 cái dán lệnh chạy backend 1 cái dán lệnh chạy frontend)
```powershell
# Windows
.\mvnw.cmd spring-boot:run

```
### 4. Chạy Frontend (Vào thu mục dự án ấn chuột phải xong có mục OPEN TERMINAL, mở 2 cửa sổ terminal 1 cái dán lệnh chạy backend 1 cái dán lệnh chạy frontend)
Mở terminal mới:
```bash
cd frontend
npm install
npm run dev
```
cái npm install này chỉ cần chạy 1 lần 
Frontend chạy tại, copy link này vào dán lên trình duyệt là ra: `http://localhost:5173`

### 5. Chạy Test (Backend)
```powershell
.\mvnw.cmd test
```
