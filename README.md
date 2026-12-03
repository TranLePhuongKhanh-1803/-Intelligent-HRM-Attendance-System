# Intelligent HRM & AI Attendance System

Hệ thống **Quản trị Nhân sự Thông minh & Chấm công AI (Intelligent HRM)** là nền tảng Web SPA/PWA quản lý toàn diện vòng đời nhân sự doanh nghiệp, kết hợp **Nhận diện khuôn mặt AI chống giả mạo (ArcFace 512-D + MiniFASNet)**, **Chấm công dự phòng bằng mã QR cá nhân ký số HMAC-SHA256**, **Kiểm soát vùng địa lý GPS Geofencing**, **Trợ lý AI Chatbot (Gemini + Live RAG)** và **Động cơ tính lương tự động**.

- **Production URL**: `https://hrmsystem.online`

---

## Kiến trúc tổng thể (5 tầng)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ TẦNG 1: CLIENT (React 18 + Vite SPA / Mobile PWA)                       │
│   Face-API.js Pre-check • html5-qrcode Live Scanner • Recharts • Socket │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS REST / WSS (Nginx + Let's Encrypt)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ TẦNG 2: API GATEWAY & BUSINESS LOGIC (Node.js + Express + Socket.IO)    │
│   JWT + RBAC • Geofencing • QR HMAC Verify • Leave/OT/Payroll Engines   │
└───────────┬───────────────────┬──────────────────────────┬──────────────┘
            │ Internal HTTP     │ Mongoose ODM             │ HTTPS API
┌───────────▼──────────┐ ┌──────▼──────────────┐ ┌─────────▼──────────────┐
│ TẦNG 3: AI SERVICE   │ │ TẦNG 4: DATABASE    │ │ TẦNG 4B: GENERATIVE AI │
│ Python FastAPI       │ │ MongoDB Atlas       │ │ Google Gemini API      │
│ DeepFace (ArcFace    │ │ 20 Mongoose Models  │ │ Live MongoDB RAG +     │
│ 512-D, MiniFASNet,   │ │ Users, Attendance,  │ │ Privacy Guardrails     │
│ Emotion CNN)         │ │ Leave, OT, Payroll  │ │                        │
└──────────────────────┘ └─────────────────────┘ └────────────────────────┘
```

---

## Tính năng nổi bật

### 1. Chấm công Đa phương thức & Chống gian lận
- **Nhận diện khuôn mặt AI (Face ID)**:
  - Tiền kiểm khuôn mặt phía Client bằng `face-api.js` (SSD MobileNetV1 + 68 Facial Landmarks) và chuẩn hóa vùng cắt `320x320`.
  - Đối sánh vector đặc trưng **ArcFace 512-D** (Cosine Distance) qua Python FastAPI Microservice (`deepface_service`).
  - **Anti-Spoofing Liveness (MiniFASNet)** phát hiện và ngăn chặn giả mạo bằng ảnh in hoặc màn hình điện thoại.
  - **Phân tích Cảm xúc thời gian thực (Emotion Analytics)** tổng hợp chỉ số tinh thần nhân viên trên Dashboard.
- **Chấm công dự phòng bằng Mã QR Cá nhân**:
  - Mỗi nhân viên được cấp mã QR định danh riêng, ký số bằng **HMAC-SHA256** (`HRMQR|v1|...`), lưu trữ và quản lý trong trang Hồ sơ & trang Chấm công.
  - Hỗ trợ xem, tải xuống **Thẻ QR nhân viên (PNG)** và **cấp lại mã QR mới** (vô hiệu hóa mã cũ ngay lập tức).
  - Giao diện **Máy quét QR trực tiếp** (`html5-qrcode`) tự động Check-in / Check-out ngay khi giải mã, hỗ trợ thêm chế độ **Quét từ ảnh QR** khi camera gặp sự cố.
  - Backend xác thực chính chủ — chặn hoàn toàn hành vi dùng mã QR của người khác để chấm công hộ.
- **Kiểm soát vị trí GPS Geofencing**:
  - Tính khoảng cách Haversine giữa tọa độ thiết bị và tâm văn phòng cấu hình (`CompanyConfig` / `SalaryConfig`).
  - Tự động áp dụng miễn trừ khi nhân viên có đơn **WFH** hoặc **Công tác** đã được duyệt.

### 2. Trợ lý AI Chatbot (Gemini + Live RAG)
- Tra cứu trực tiếp dữ liệu cá nhân theo thời gian thực (công tháng, quỹ phép, bảng lương, ca làm việc, nội quy công ty).
- Tích hợp cơ chế bảo mật dữ liệu theo quyền hạn người dùng đang đăng nhập (Privacy Guardrail).

### 3. Quản trị Nhân sự & Tiền lương Toàn diện
- **Phân quyền đa cấp (RBAC)**: `Admin`, `HR Manager`, `Line Manager`, `Accounting` và `Employee`.
- **Hồ sơ, Phòng ban, Chức vụ & Hợp đồng lao động**: Quản lý thông tin nhân sự, mã nhân viên tự động chuẩn hóa, phụ lục/hợp đồng lao động, thông tin ngân hàng thụ hưởng.
- **Lịch làm việc & Ca trực**: Lịch cố định theo ngày trong tuần (`FixedWorkSchedule`), quản lý ca (`Shift`), phân ca (`WorkSchedule`) và ngày lễ (`Event`).
- **Quy trình Đơn từ & Giải trình**:
  - Nghỉ phép (`LeaveRequest`), Làm thêm giờ (`OvertimeRequest`), Giải trình chấm công (`AttendanceRegularization`) kèm nhật ký kiểm toán (`AttendanceAuditLog`).
  - Đề xuất tuyển dụng (`RecruitmentProposal`) và Đề xuất khen thưởng (`RewardProposal`).
- **Động cơ Tính lương & Phiếu lương (`Salary` & `Payslip`)**:
  - Tự động tổng hợp công thực tế, phép có lương, đi muộn/về sớm, hệ số OT, phụ cấp/khấu trừ, BHXH & thuế TNCN theo cấu hình động (`SalaryConfig`).
  - Xuất phiếu lương cá nhân, hỗ trợ nhân viên phản hồi/khiếu nại trực tiếp trên phiếu lương.
- **Thông báo Thời gian thực & Khôi phục mật khẩu OTP**:
  - Bảng tin nội bộ (`Announcement`), thông báo thời gian thực qua **Socket.IO**.
  - Gửi mã OTP đặt lại mật khẩu qua Gmail SMTPS (Native TLS).

---

## Công nghệ sử dụng

| Thành phần | Công nghệ / Thư viện chính |
| :--- | :--- |
| **Frontend** | React 18, Vite 5, React Router 6, Axios, Recharts, `face-api.js`, `html5-qrcode`, `socket.io-client` |
| **Backend** | Node.js, Express 4, Mongoose 8, JWT, bcryptjs, `qrcode`, Socket.IO 4 |
| **AI Microservice** | Python, FastAPI, Uvicorn, DeepFace (`ArcFace`, `MiniFASNet`), OpenCV, TensorFlow/tf-keras |
| **Database** | MongoDB / MongoDB Atlas |
| **Generative AI** | Google Gemini API (Live RAG Context Injection) |
| **Triển khai** | Ubuntu VPS, Nginx Reverse Proxy (SSL Let's Encrypt), PM2, GitHub Actions CI/CD |

---

## Cấu trúc thư mục

```text
intelligent-hrm-attendance/
├── backend/                     # Node.js + Express REST API & Socket.IO Server
│   ├── config/                  # Kết nối MongoDB, cấu hình hệ thống
│   ├── controllers/             # Auth, Attendance, Employee, Leave, OT, Salary, AI Chatbot...
│   ├── middleware/              # JWT auth, RBAC, phân quyền phòng ban
│   ├── models/                  # 20 Mongoose Schemas (User, Attendance, Contract, Salary, Payslip...)
│   ├── routes/                  # 21 nhóm REST API routes (/api/*)
│   ├── utils/                   # qrUtils (HMAC QR), emailUtils (SMTPS OTP), employeeCodeUtils...
│   ├── server.js                # Entry point (Express + Socket.IO)
│   └── seed.js                  # Script khởi tạo dữ liệu mẫu
├── deepface_service/            # Python FastAPI AI Microservice
│   ├── main.py                  # API trích xuất embedding 512-D, Anti-spoofing, Emotion
│   └── requirements.txt         # Thư viện Python
├── frontend/                    # React 18 + Vite Web SPA / PWA
│   ├── public/models/           # Trọng số face-api.js (SSD MobileNetV1, 68 Landmarks)
│   ├── src/
│   │   ├── components/          # Layout, ChatbotWidget, PersonalQRModal, StatusBadge...
│   │   ├── context/             # AuthContext, SocketContext
│   │   ├── pages/               # AttendancePage, ProfilePage, Dashboards, Salary, Leave, OT...
│   │   ├── services/            # Axios client & interceptors
│   │   └── App.jsx              # Routing & phân quyền giao diện
│   └── vite.config.js
├── .github/workflows/           # CI/CD tự động build & deploy lên VPS
├── .gitignore
└── README.md
```

---

## Hướng dẫn Cài đặt & Chạy Local

### Yêu cầu môi trường
- **Node.js** `>= 18`
- **Python** `3.10` hoặc `3.11` (khuyến nghị dùng Virtual Environment `.venv`)
- **MongoDB** (Local hoặc MongoDB Atlas URI)

### Bước 1: Khởi chạy AI Microservice (`deepface_service`)
```bash
cd deepface_service
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
python main.py
```
> Service chạy mặc định tại `http://localhost:8000` (Swagger UI: `http://localhost:8000/docs`).

### Bước 2: Cấu hình & Khởi chạy Backend (`backend`)
Tạo file `backend/.env` với các biến môi trường cần thiết:
```env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<dbname>
JWT_SECRET=your_super_secret_jwt_key
DEEPFACE_API_URL=http://localhost:8000
GEMINI_API_KEY=your_gemini_api_key

# Tùy chọn: Gửi email OTP Quên mật khẩu qua Gmail App Password
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_char_app_password
```

Cài đặt dependencies và khởi động server:
```bash
cd backend
npm install
# (Tùy chọn) Khởi tạo dữ liệu mẫu lần đầu:
# node seed.js
npm run dev
```
> Backend API chạy mặc định tại `http://localhost:5000`.

### Bước 3: Khởi chạy Frontend (`frontend`)
```bash
cd frontend
npm install
npm run dev
```
> Giao diện Web chạy tại `http://localhost:5173`.

---

## Triển khai Production (VPS)

Hệ thống được triển khai tại **`https://hrmsystem.online`** với kiến trúc:
- **Nginx** phục vụ bản build tĩnh `frontend/dist` và reverse proxy `/api` & `/socket.io` tới Node.js (`5000`).
- **PM2** quản lý tiến trình nền cho Backend Node.js và FastAPI DeepFace Service (`8000`).
- **GitHub Actions** tự động pull code, build frontend và reload dịch vụ khi push lên nhánh `main`.
