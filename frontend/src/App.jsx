import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { LuShieldAlert } from 'react-icons/lu';
import LoginPage from './pages/LoginPage';
import AdminDashboard from './pages/AdminDashboard';
import HRDashboard from './pages/HRDashboard';
import EmployeeManagement from './pages/EmployeeManagement';
import AttendancePage from './pages/AttendancePage';
import AttendanceHistory from './pages/AttendanceHistory';
import EmployeeDashboard from './pages/EmployeeDashboard';
import SalaryManagement from './pages/SalaryManagement';
import EmployeeSalary from './pages/EmployeeSalary';
import ProfilePage from './pages/ProfilePage';
import LeaveManagement from './pages/LeaveManagement';
import WorkCalendar from './pages/WorkCalendar';
import OvertimeManagement from './pages/OvertimeManagement';
import SalaryConfig from './pages/SalaryConfig';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import AnnouncementManagement from './pages/AnnouncementManagement';
import ShiftManagement from './pages/ShiftManagement';
import WorkSchedule from './pages/WorkSchedule';
import ContractManagement from './pages/ContractManagement';
import DepartmentManagement from './pages/DepartmentManagement';
import RewardManagement from './pages/RewardManagement';
import RecruitmentManagement from './pages/RecruitmentManagement';

import { ErrorBoundary } from './components/common/ErrorBoundary';

export const getRoleDashboardPath = (user) => {
  if (!user) return '/login';
  if (user.role === 'admin') return '/admin';
  if (user.role === 'manager') {
    const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
    const isHR = deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự') || user?.permissions?.includes('manage_hr');
    const isAccounting = deptName === 'Accounting' || deptName?.toLowerCase()?.includes('kế toán') || deptName?.toLowerCase()?.includes('accounting') || user?.permissions?.includes('manage_salary');
    if (isHR) return '/hr/dashboard';
    if (isAccounting) return '/accounting/dashboard';
    return '/manager/dashboard';
  }
  return '/employee/dashboard';
};

const AccessDeniedView = ({ message = 'Bạn không có quyền truy cập vào chức năng này. Trang này chỉ dành cho tài khoản có thẩm quyền tương ứng trong hệ thống.' }) => {
  const { user } = useAuth();
  return (
    <div className="page-container" style={{ padding: '40px 24px', textAlign: 'center', width: '100%', minHeight: 'calc(100vh - 120px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ maxWidth: '520px', width: '100%', background: 'var(--bg-card, #111827)', padding: '36px 28px', borderRadius: '12px', border: '1px solid var(--border-color, #1e293b)', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <LuShieldAlert size={28} />
        </div>
        <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary, #f8fafc)', marginBottom: '8px' }}>
          Quyền truy cập bị giới hạn
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6, marginBottom: '24px' }}>
          {message}
        </p>
        <button 
          type="button" 
          className="btn btn-primary"
          onClick={() => window.location.href = getRoleDashboardPath(user)}
          style={{ fontSize: '13px', padding: '8px 20px', fontWeight: 600 }}
        >
          Quay lại Dashboard
        </button>
      </div>
    </div>
  );
};

const ProtectedRoute = ({ 
  children, 
  adminOrManager = false,
  adminOnly = false,
  accountingOnly = false,
  hrOnly = false,
  historyRoute = false,
  rewardsRoute = false,
  overtimeRoute = false,
  recruitmentRoute = false,
  leaveRoute = false
}) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-spinner">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (adminOrManager && user.role !== 'admin' && user.role !== 'manager') return <Navigate to="/employee/dashboard" replace />;

  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isSuperAdmin = user?.role === 'admin';
  const isHR = user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự'));
  const isAccounting = (user?.role === 'manager' && (deptName === 'Accounting' || deptName?.toLowerCase()?.includes('kế toán') || deptName?.toLowerCase()?.includes('accounting'))) || user?.permissions?.includes('manage_salary');
  const isLineManager = user?.role === 'manager' && !isHR && !isAccounting;

  // Super Admin only routes (Cơ cấu tổ chức & Bổ nhiệm, Cấu hình lương & phạt)
  if (adminOnly && !isSuperAdmin) {
    return <Layout><AccessDeniedView message="Chức năng này chỉ dành riêng cho Super Admin quản trị hệ thống." /></Layout>;
  }

  // Accounting only routes (Bảng lương & Báo cáo Quỹ lương) - Accounting Manager & Super Admin allowed
  if (accountingOnly && !isAccounting && !isSuperAdmin) {
    return (
      <Layout>
        <AccessDeniedView message="Chức năng Bảng lương & Báo cáo Quỹ lương chỉ dành cho Trưởng phòng Kế toán và Super Admin." />
      </Layout>
    );
  }

  // HR only routes (Hợp đồng, Quản lý ca & Lịch làm) - Super Admin is BLOCKED
  if (hrOnly && !isHR && !user?.permissions?.includes('manage_hr')) {
    return (
      <Layout>
        <AccessDeniedView message="Chức năng này chỉ dành riêng cho Trưởng phòng Nhân sự (HR Manager)." />
      </Layout>
    );
  }

  // History route (Báo cáo & Giám sát chấm công): HR Manager, Accounting Manager, Line Manager & Super Admin allowed
  if (historyRoute && !isHR && !isAccounting && !isSuperAdmin && !isLineManager) {
    return (
      <Layout>
        <AccessDeniedView message="Chức năng Giám sát & Báo cáo chấm công chỉ dành cho Trưởng phòng ban, Trưởng phòng Nhân sự, Kế toán và Super Admin." />
      </Layout>
    );
  }

  // Rewards route (Khen thưởng): Line Manager, HR Manager, Accounting Manager only - Super Admin is BLOCKED
  if (rewardsRoute && (isSuperAdmin || (!isLineManager && !isHR && !isAccounting))) {
    return (
      <Layout>
        <AccessDeniedView message="Chức năng Thi đua Khen thưởng & Thẩm định KPI chỉ dành cho Trưởng phòng ban (Line Manager), Trưởng phòng Nhân sự (HR Manager) và Kế toán." />
      </Layout>
    );
  }

  // Overtime route (Làm thêm OT): Line Manager, HR Manager, Accounting Manager & Super Admin allowed
  if (overtimeRoute && !isSuperAdmin && !isLineManager && !isHR && !isAccounting) {
    return (
      <Layout>
        <AccessDeniedView message="Chức năng Quản lý Làm thêm giờ (OT) chỉ dành cho Trưởng phòng ban, Trưởng phòng Nhân sự, Kế toán và Super Admin." />
      </Layout>
    );
  }

  // Recruitment route (Tuyển dụng): Line Manager, HR Manager & Accounting Manager - Super Admin is BLOCKED
  if (recruitmentRoute && (isSuperAdmin || (!isLineManager && !isHR && !isAccounting))) {
    return (
      <Layout>
        <AccessDeniedView message="Chức năng Đề xuất & Tiếp nhận Tuyển dụng chỉ dành cho Trưởng phòng ban (Line Manager), Trưởng phòng Nhân sự và Trưởng phòng Kế toán." />
      </Layout>
    );
  }

  return children;
};

const AppRoutes = () => {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={user ? <Navigate to={getRoleDashboardPath(user)} replace /> : <LoginPage />} />
      
      {/* Role-Specific Dashboard Routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute adminOrManager>
            {user?.role === 'manager' ? (
              <Navigate to={getRoleDashboardPath(user)} replace />
            ) : (
              <Layout><AdminDashboard /></Layout>
            )}
          </ProtectedRoute>
        }
      />
      <Route path="/hr/dashboard" element={<ProtectedRoute hrOnly><Layout><HRDashboard /></Layout></ProtectedRoute>} />
      <Route path="/accounting/dashboard" element={<ProtectedRoute accountingOnly><Layout><AdminDashboard /></Layout></ProtectedRoute>} />
      <Route path="/manager/dashboard" element={<ProtectedRoute adminOrManager><Layout><AdminDashboard /></Layout></ProtectedRoute>} />

      {/* Admin/Manager Operational Routes */}
      <Route path="/admin/employees" element={<ProtectedRoute adminOrManager><Layout><EmployeeManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/face-management" element={<ProtectedRoute adminOrManager><Navigate to="/admin/employees?tab=faceid" replace /></ProtectedRoute>} />
      <Route path="/admin/departments" element={<ProtectedRoute adminOnly><Layout><DepartmentManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/contracts" element={<ProtectedRoute hrOnly><Layout><ContractManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/rewards" element={<ProtectedRoute rewardsRoute><Layout><RewardManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/recruitment" element={<ProtectedRoute recruitmentRoute><Layout><RecruitmentManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/attendance" element={<ProtectedRoute adminOrManager><Navigate to="/attendance" replace /></ProtectedRoute>} />
      <Route path="/admin/history" element={<ProtectedRoute historyRoute><Layout><AttendanceHistory /></Layout></ProtectedRoute>} />
      <Route path="/admin/salary" element={<ProtectedRoute accountingOnly><Layout><SalaryManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/announcements" element={<ProtectedRoute adminOrManager><Layout><AnnouncementManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/shifts" element={<ProtectedRoute hrOnly><Layout><ShiftManagement /></Layout></ProtectedRoute>} />
      <Route path="/admin/schedules" element={<ProtectedRoute hrOnly><Layout><WorkSchedule /></Layout></ProtectedRoute>} />
      <Route path="/admin/overtime" element={<ProtectedRoute overtimeRoute><Navigate to="/leave?tab=overtime" replace /></ProtectedRoute>} />
      <Route path="/admin/salary-config" element={<ProtectedRoute adminOnly><Layout><SalaryConfig /></Layout></ProtectedRoute>} />
      
      {/* Employee Routes */}
      <Route path="/employee/dashboard" element={<ProtectedRoute><Layout><EmployeeDashboard /></Layout></ProtectedRoute>} />
      <Route path="/employee" element={<ProtectedRoute><Layout><EmployeeDashboard /></Layout></ProtectedRoute>} />
      <Route path="/attendance" element={<ProtectedRoute><Layout><AttendancePage /></Layout></ProtectedRoute>} />
      <Route path="/employee/salary" element={<ProtectedRoute><Layout><EmployeeSalary /></Layout></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><Layout><ProfilePage /></Layout></ProtectedRoute>} />
      <Route path="/leave" element={<ProtectedRoute leaveRoute><Layout><LeaveManagement /></Layout></ProtectedRoute>} />
      <Route path="/leaves" element={<ProtectedRoute leaveRoute><Navigate to="/leave" replace /></ProtectedRoute>} />
      <Route path="/admin/leaves" element={<ProtectedRoute leaveRoute><Navigate to="/leave" replace /></ProtectedRoute>} />
      <Route path="/calendar" element={<ProtectedRoute><Layout><WorkCalendar /></Layout></ProtectedRoute>} />
      <Route path="/overtime" element={<ProtectedRoute><Layout><OvertimeManagement /></Layout></ProtectedRoute>} />
      
      {/* Default redirect */}
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
};

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <Router>
            <AppRoutes />
          </Router>
        </SocketProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
