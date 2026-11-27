import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { 
  LuLayoutDashboard, 
  LuUsers, 
  LuCamera, 
  LuClock, 
  LuLogOut, 
  LuSun, 
  LuMoon, 
  LuDollarSign, 
  LuUser, 
  LuCalendar, 
  LuBell, 
  LuCheckCheck, 
  LuFileText, 
  LuSettings, 
  LuMenu, 
  LuBuilding2,
  LuSearch, 
  LuBriefcase,
  LuShieldCheck,
  LuSparkles,
  LuAward,
  LuUserPlus,
  LuHistory,
  LuChartBar,
  LuMessageSquareWarning,
  LuSend,
  LuLock,
  LuFileCheck,
  LuFilePlus2,
  LuX
} from 'react-icons/lu';
import api from '../services/api';
import ChatbotWidget from './common/ChatbotWidget';

const Layout = ({ children }) => {
  const { user, logout, theme, toggleTheme } = useAuth();
  const { notifications, setNotifications, addInitialNotifications } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const notificationRef = useRef(null);

  useEffect(() => {
    if (user) {
      api.get('/notifications').then(res => addInitialNotifications(res.data)).catch(console.error);
    }
  }, [user]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
    } catch (err) {
      console.error(err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error(err);
    }
  };

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isSuperAdmin = user?.role === 'admin';
  const isHRManager = user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự') || user?.permissions?.includes('manage_hr'));
  const isAccountingManager = user?.role === 'manager' && (deptName === 'Accounting' || deptName?.toLowerCase()?.includes('kế toán') || deptName?.toLowerCase()?.includes('accounting') || user?.permissions?.includes('manage_salary'));
  const isLineManager = user?.role === 'manager' && !isHRManager && !isAccountingManager;

  // 1. Line Manager (Trưởng phòng ban)
  const lineManagerLinks = [
    {
      title: 'TỔNG QUAN',
      items: [
        { path: '/manager/dashboard', label: 'Dashboard Phòng ban', icon: <LuLayoutDashboard size={18} /> },
      ]
    },
    {
      title: 'CÔNG VIỆC PHÒNG BAN',
      items: [
        { path: '/admin/employees', label: 'Nhân viên phòng ban', icon: <LuUsers size={18} /> },
        { path: '/leave', label: 'Duyệt đơn phòng ban', icon: <LuFileCheck size={18} /> },
        { path: '/admin/history', label: 'Giám sát chấm công phòng ban', icon: <LuHistory size={18} /> },
      ]
    },
    {
      title: 'ĐỀ XUẤT',
      items: [
        { path: '/admin/rewards', label: 'Đề xuất khen thưởng', icon: <LuAward size={18} /> },
        { path: '/admin/recruitment', label: 'Đề xuất tuyển dụng', icon: <LuUserPlus size={18} /> },
      ]
    },
    {
      title: 'THÔNG TIN & LỊCH',
      items: [
        { path: '/calendar', label: 'Lịch làm việc & Sự kiện', icon: <LuCalendar size={18} /> },
        { path: '/admin/announcements', label: 'Bảng tin nội bộ', icon: <LuBell size={18} /> },
      ]
    },
    {
      title: 'CÁ NHÂN',
      items: [
        { path: '/profile', label: 'Hồ sơ cá nhân', icon: <LuShieldCheck size={18} /> },
        { path: '/attendance', label: 'Chấm công', icon: <LuCamera size={18} /> },
        { path: '/employee/salary', label: 'Phiếu lương', icon: <LuDollarSign size={18} /> },
      ]
    }
  ];

  // 2. HR Manager (Trưởng phòng Nhân sự)
  const hrManagerLinks = [
    {
      title: 'TỔNG QUAN',
      items: [
        { path: '/hr/dashboard', label: 'Dashboard Nhân sự', icon: <LuLayoutDashboard size={18} /> },
      ]
    },
    {
      title: 'QUẢN LÝ NHÂN SỰ',
      items: [
        { path: '/admin/employees', label: 'Hồ sơ nhân viên', icon: <LuUsers size={18} /> },
        { path: '/admin/recruitment', label: 'Tuyển dụng & Tiếp nhận', icon: <LuUserPlus size={18} /> },
        { path: '/admin/shifts', label: 'Quản lý ca & Lịch làm việc', icon: <LuCalendar size={18} /> },
      ]
    },
    {
      title: 'HỢP ĐỒNG',
      items: [
        { path: '/admin/contracts', label: 'Hợp đồng lao động', icon: <LuFileText size={18} /> },
        { path: '/admin/contracts?tab=expiring', label: 'Hợp đồng sắp hết hạn', icon: <LuHistory size={18} /> },
      ]
    },
    {
      title: 'CHẤM CÔNG',
      items: [
        { path: '/admin/history', label: 'Giám sát chấm công', icon: <LuClock size={18} /> },
        { path: '/admin/employees?tab=faceid', label: 'Quản lý Face ID', icon: <LuCamera size={18} /> },
      ]
    },
    {
      title: 'ĐƠN TỪ',
      items: [
        { path: '/leave', label: 'Duyệt đơn phòng ban', icon: <LuFileCheck size={18} /> },
        { path: '/admin/rewards', label: 'Duyệt khen thưởng', icon: <LuAward size={18} /> },
      ]
    },
    {
      title: 'THÔNG TIN & LỊCH',
      items: [
        { path: '/calendar', label: 'Lịch làm việc & Sự kiện', icon: <LuCalendar size={18} /> },
        { path: '/admin/announcements', label: 'Bảng tin nội bộ', icon: <LuBell size={18} /> },
      ]
    },
    {
      title: 'CÁ NHÂN',
      items: [
        { path: '/profile', label: 'Hồ sơ cá nhân', icon: <LuShieldCheck size={18} /> },
        { path: '/attendance', label: 'Chấm công', icon: <LuCamera size={18} /> },
        { path: '/employee/salary', label: 'Phiếu lương', icon: <LuDollarSign size={18} /> },
      ]
    }
  ];

  // 3. Accounting Manager (Trưởng phòng Kế toán)
  const accountingManagerLinks = [
    {
      title: 'TỔNG QUAN',
      items: [
        { path: '/accounting/dashboard', label: 'Dashboard Kế toán', icon: <LuLayoutDashboard size={18} /> },
      ]
    },
    {
      title: 'QUẢN LÝ PHÒNG BAN',
      items: [
        { path: '/admin/employees', label: 'Nhân viên phòng ban', icon: <LuUsers size={18} /> },
        { path: '/leave', label: 'Duyệt đơn phòng ban', icon: <LuFileCheck size={18} /> },
        { path: '/admin/history', label: 'Giám sát chấm công phòng ban', icon: <LuHistory size={18} /> },
      ]
    },
    {
      title: 'ĐỀ XUẤT',
      items: [
        { path: '/admin/rewards', label: 'Đề xuất khen thưởng', icon: <LuAward size={18} /> },
        { path: '/admin/recruitment', label: 'Đề xuất tuyển dụng', icon: <LuUserPlus size={18} /> },
      ]
    },
    {
      title: 'QUẢN LÝ TIỀN LƯƠNG',
      items: [
        { path: '/admin/salary', label: 'Quản lý kỳ lương', icon: <LuDollarSign size={18} /> },
        { path: '/admin/salary?tab=complaints', label: 'Khiếu nại bảng lương', icon: <LuMessageSquareWarning size={18} /> },
      ]
    },
    {
      title: 'BÁO CÁO',
      items: [
        { path: '/admin/history?view=report', label: 'Báo cáo chấm công', icon: <LuClock size={18} /> },
        { path: '/admin/salary?view=report', label: 'Báo cáo tiền lương', icon: <LuChartBar size={18} /> },
      ]
    },
    {
      title: 'THÔNG TIN & LỊCH',
      items: [
        { path: '/calendar', label: 'Lịch làm việc & Sự kiện', icon: <LuCalendar size={18} /> },
        { path: '/admin/announcements', label: 'Bảng tin nội bộ', icon: <LuBell size={18} /> },
      ]
    },
    {
      title: 'CÁ NHÂN',
      items: [
        { path: '/profile', label: 'Hồ sơ cá nhân', icon: <LuShieldCheck size={18} /> },
        { path: '/attendance', label: 'Chấm công', icon: <LuCamera size={18} /> },
        { path: '/employee/salary', label: 'Phiếu lương', icon: <LuDollarSign size={18} /> },
      ]
    }
  ];

  // 4. Super Admin
  const superAdminLinks = [
    {
      title: 'TỔNG QUAN',
      items: [
        { path: '/admin', label: 'Dashboard quản trị', icon: <LuLayoutDashboard size={18} /> },
      ]
    },
    {
      title: 'TỔ CHỨC & PHÊ DUYỆT',
      items: [
        { path: '/admin/departments', label: 'Cơ cấu phòng ban & Bổ nhiệm', icon: <LuBuilding2 size={18} /> },
        { path: '/leave', label: 'Phê duyệt đơn từ & Cấp quản lý', icon: <LuFileCheck size={18} /> },
      ]
    },
    {
      title: 'BÁO CÁO & KIỂM TOÁN',
      items: [
        { path: '/admin/history', label: 'Báo cáo & Nhật ký chấm công', icon: <LuClock size={18} /> },
        { path: '/admin/salary', label: 'Báo cáo tổng hợp bảng lương', icon: <LuDollarSign size={18} /> },
      ]
    },
    {
      title: 'QUẢN TRỊ HỆ THỐNG',
      items: [
        { path: '/admin/salary-config', label: 'Cấu hình tham số tính lương', icon: <LuSettings size={18} /> },
        { path: '/admin/employees?tab=rbac', label: 'Tài khoản & Phân quyền', icon: <LuShieldCheck size={18} /> },
      ]
    },
    {
      title: 'TRUYỀN THÔNG & LỊCH',
      items: [
        { path: '/admin/announcements', label: 'Bảng tin nội bộ', icon: <LuBell size={18} /> },
        { path: '/calendar', label: 'Lịch & Sự kiện công ty', icon: <LuCalendar size={18} /> },
      ]
    }
  ];

  // 5. Regular Employee
  const employeeLinks = [
    {
      title: 'TỔNG QUAN',
      items: [
        { path: '/employee/dashboard', label: 'Dashboard Cá nhân', icon: <LuLayoutDashboard size={18} /> },
      ]
    },
    {
      title: 'CÔNG VIỆC CỦA TÔI',
      items: [
        { path: '/attendance', label: 'Chấm công Face ID', icon: <LuCamera size={18} /> },
        { path: '/calendar', label: 'Lịch làm việc', icon: <LuCalendar size={18} /> },
        { path: '/leave', label: 'Đơn xin nghỉ & Đi trễ', icon: <LuFileText size={18} /> },
        { path: '/overtime', label: 'Đăng ký làm thêm (OT)', icon: <LuClock size={18} /> },
        { path: '/employee/salary', label: 'Phiếu lương điện tử', icon: <LuDollarSign size={18} /> },
      ]
    },
    {
      title: 'CÁ NHÂN',
      items: [
        { path: '/profile', label: 'Hồ sơ cá nhân', icon: <LuShieldCheck size={18} /> },
      ]
    }
  ];

  let menuGroups = employeeLinks;
  if (isSuperAdmin) menuGroups = superAdminLinks;
  else if (isHRManager) menuGroups = hrManagerLinks;
  else if (isAccountingManager) menuGroups = accountingManagerLinks;
  else if (isLineManager) menuGroups = lineManagerLinks;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getPageTitle = () => {
    const currentFullPath = location.pathname + (location.search || '');
    let matched;
    for (const group of menuGroups) {
      matched = group.items.find(l => l.path === currentFullPath);
      if (matched) return matched.label;
    }
    for (const group of menuGroups) {
      matched = group.items.find(l => l.path.split('?')[0] === location.pathname);
      if (matched) return matched.label;
    }
    const fallbackTitles = {
      '/profile': 'Hồ sơ cá nhân',
      '/attendance': 'Chấm công & Điểm danh AI',
      '/calendar': 'Lịch làm việc & Sự kiện',
      '/leave': 'Quản lý Đơn từ & Nghỉ phép',
      '/overtime': 'Đăng ký Làm thêm giờ (OT)',
      '/employee/salary': 'Phiếu lương điện tử',
      '/employee/dashboard': 'Dashboard Nhân viên',
      '/hr/dashboard': 'Dashboard Nhân sự',
      '/admin': isSuperAdmin ? 'Dashboard Hệ thống' : 'Dashboard Phòng ban',
    };
    if (fallbackTitles[location.pathname]) return fallbackTitles[location.pathname];
    return 'HRM Platform';
  };

  const handleNotificationClick = (notif) => {
    if (!notif.isRead) {
      markAsRead(notif._id);
    }
    setShowNotifications(false);

    const type = (notif.type || '').toLowerCase();
    const title = (notif.title || '').toLowerCase();

    if (type.includes('regularization') || title.includes('giải trình')) {
      navigate('/leave?tab=regularizations');
    } else if (type.includes('overtime') || type.includes('ot_') || title.includes('tăng ca') || title.includes('làm thêm')) {
      navigate('/leave?tab=overtime');
    } else if (type.includes('leave') || title.includes('nghỉ phép')) {
      navigate('/leave');
    } else if (type.includes('complaint') || title.includes('khiếu nại lương')) {
      navigate(isAccountingManager ? '/admin/salary?tab=complaints' : '/employee/salary');
    } else if (type.includes('salary') || type.includes('payslip') || title.includes('phiếu lương') || title.includes('bảng lương')) {
      navigate(isAccountingManager ? '/admin/salary' : '/employee/salary');
    } else if (type.includes('reward') || title.includes('khen thưởng')) {
      if (isHRManager || isLineManager || isAccountingManager) navigate('/admin/rewards');
    } else if (type.includes('recruitment') || title.includes('tuyển dụng')) {
      if (isHRManager || isLineManager || isAccountingManager) navigate('/admin/recruitment');
    } else if (type.includes('contract') || title.includes('hợp đồng')) {
      if (isHRManager || isSuperAdmin) navigate('/admin/contracts?tab=expiring');
    }
  };

  return (
    <div className="app-layout">
      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div className="sidebar-overlay" onClick={() => setIsMobileMenuOpen(false)}></div>
      )}

      {/* Enterprise Sidebar */}
      <aside className={`sidebar ${isMobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-logo" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="sidebar-logo-icon">
              <LuBuilding2 size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700, letterSpacing: '-0.01em' }}>
                HRM Platform
              </h2>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Enterprise Attendance AI
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon mobile-menu-btn"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Đóng menu"
            style={{ width: '32px', height: '32px', flexShrink: 0 }}
          >
            <LuX size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {menuGroups.map((group, index) => (
            <div key={index} style={{ marginBottom: '1.25rem' }}>
              <div
                style={{
                  fontSize: '0.72rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--text-muted)',
                  marginBottom: '0.5rem',
                  paddingLeft: '1rem',
                  fontWeight: 700
                }}
              >
                {group.title}
              </div>
              {group.items.map((link, itemIdx) => {
                const currentFullPath = location.pathname + (location.search || '');
                const hasExactSiblingMatch = menuGroups.some(g =>
                  g.items.some(other => other.path !== link.path && other.path === currentFullPath)
                );
                const isActive = link.path.includes('?')
                  ? currentFullPath === link.path
                  : ((location.pathname === link.path || (link.path === '/employee/dashboard' && location.pathname === '/employee')) && !hasExactSiblingMatch);
                return (
                  <button
                    key={`${group.title}-${link.label}-${link.path}-${itemIdx}`}
                    className={`sidebar-link ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      navigate(link.path);
                      setIsMobileMenuOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      width: '100%',
                      padding: '10px 16px',
                      borderRadius: '8px',
                      border: 'none',
                      background: isActive ? 'var(--accent-primary-glow)' : 'transparent',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      fontWeight: isActive ? 600 : 500,
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center' }}>{link.icon}</span>
                    <span>{link.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div
          className="sidebar-user"
          onClick={() => navigate('/profile')}
          title="Xem hồ sơ tài khoản"
          style={{ borderTop: '1px solid var(--border-color)', padding: '16px', cursor: 'pointer' }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #6366f1, #3b82f6)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.9rem',
              flexShrink: 0
            }}
          >
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div className="sidebar-user-info" style={{ overflow: 'hidden', flex: 1 }}>
            <div className="sidebar-user-name" style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name}
            </div>
            <div className="sidebar-user-role" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {user?.role === 'admin' ? 'Super Admin' : (user?.role === 'manager' ? (deptName ? `${deptName} Manager` : 'Quản lý') : 'Nhân viên')}
            </div>
          </div>
        </div>
      </aside>

      {/* Top Header */}
      <header className="header" style={{ height: 'var(--header-height)', padding: '0 32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button
            className="btn-icon mobile-menu-btn"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Mở menu"
          >
            <LuMenu size={20} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 className="header-title" style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                {getPageTitle()}
              </h1>
              <span className="header-enterprise-badge" style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '1px 8px',
                borderRadius: '9999px',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                color: '#10b981',
                fontSize: '11px',
                fontWeight: 600
              }}>
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10b981' }} />
                SaaS Enterprise
              </span>
            </div>
          </div>
        </div>

        {/* Global Quick Search Mockup (SaaS Signature) */}
        <div style={{ display: 'none', alignItems: 'center', gap: '8px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '6px 14px', fontSize: '12px', color: 'var(--text-muted)', minWidth: '260px', cursor: 'pointer' }} className="d-md-flex">
          <LuSearch size={14} />
          <span style={{ flex: 1 }}>Tìm nhanh hồ sơ, đơn từ...</span>
          <kbd style={{ fontSize: '10px', padding: '2px 5px', borderRadius: '4px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontFamily: 'monospace' }}>⌘K</kbd>
        </div>

        <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Notification Center */}
          <div className="notification-wrapper" ref={notificationRef} style={{ position: 'relative' }}>
            <button 
              className="btn-icon" 
              onClick={() => setShowNotifications(!showNotifications)}
              style={{ position: 'relative', width: '38px', height: '38px', borderRadius: '8px' }}
              aria-label="Xem thông báo"
            >
              <LuBell size={18} />
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '4px',
                  right: '4px',
                  background: 'var(--accent-danger)',
                  color: 'white',
                  borderRadius: '9999px',
                  fontSize: '10px',
                  padding: '1px 6px',
                  fontWeight: 700,
                  lineHeight: '1.2'
                }}>
                  {unreadCount}
                </span>
              )}
            </button>
            
            {showNotifications && (
              <div className="notification-dropdown" style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '360px',
                background: 'var(--bg-secondary)',
                boxShadow: 'var(--shadow-lg)',
                borderRadius: 'var(--radius-md)',
                zIndex: 1000,
                border: '1px solid var(--border-color)',
                overflow: 'hidden'
              }}>
                <div style={{
                  padding: '14px 16px',
                  borderBottom: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--bg-card)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Thông báo hệ thống
                    </h4>
                    {unreadCount > 0 && (
                      <span style={{ fontSize: '0.75rem', background: 'var(--status-pending-bg)', color: 'var(--status-pending-text)', padding: '2px 8px', borderRadius: '9999px', fontWeight: 600 }}>
                        {unreadCount} mới
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllAsRead}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--accent-primary)',
                        cursor: 'pointer',
                        fontSize: '0.8125rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontWeight: 600
                      }}
                    >
                      <LuCheckCheck size={16} /> Đọc tất cả
                    </button>
                  )}
                </div>

                <div style={{ maxHeight: '380px', overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                      Không có thông báo mới nào
                    </div>
                  ) : (
                    notifications.map(notif => (
                      <div 
                        key={notif._id} 
                        onClick={() => handleNotificationClick(notif)}
                        style={{ 
                          padding: '12px 16px',
                          borderBottom: '1px solid var(--border-color)', 
                          background: notif.isRead ? 'transparent' : 'var(--bg-input)',
                          cursor: 'pointer',
                          transition: 'background var(--transition-fast)'
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
                          {notif.title}
                        </div>
                        <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          {notif.message}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                          {new Date(notif.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            className="btn-icon"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            style={{ width: '38px', height: '38px', borderRadius: '8px' }}
            aria-label="Đổi giao diện sáng/tối"
          >
            {theme === 'dark' ? <LuSun size={18} /> : <LuMoon size={18} />}
          </button>

          {/* Logout */}
          <button
            className="btn btn-secondary header-logout-btn"
            onClick={handleLogout}
            title="Đăng xuất"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '38px', padding: '0 14px', fontSize: '0.875rem' }}
          >
            <LuLogOut size={16} />
            <span className="header-logout-text">Đăng xuất</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="main-content">
        <div className="page-enter">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (Visible on screens <= 768px) */}
      <nav className="mobile-bottom-nav" aria-label="Điều hướng di động">
        <button
          type="button"
          className={`mobile-bottom-nav-item ${['/admin', '/hr/dashboard', '/accounting/dashboard', '/manager/dashboard', '/employee/dashboard', '/employee'].includes(location.pathname) ? 'active' : ''}`}
          onClick={() => {
            if (isSuperAdmin) navigate('/admin');
            else if (isHRManager) navigate('/hr/dashboard');
            else if (isAccountingManager) navigate('/accounting/dashboard');
            else if (isLineManager) navigate('/manager/dashboard');
            else navigate('/employee/dashboard');
          }}
        >
          <LuLayoutDashboard size={19} />
          <span>Tổng quan</span>
        </button>

        {!isSuperAdmin ? (
          <button
            type="button"
            className={`mobile-bottom-nav-item ${location.pathname === '/attendance' ? 'active' : ''}`}
            onClick={() => navigate('/attendance')}
          >
            <LuCamera size={19} />
            <span>Chấm công</span>
          </button>
        ) : (
          <button
            type="button"
            className={`mobile-bottom-nav-item ${location.pathname === '/admin/departments' ? 'active' : ''}`}
            onClick={() => navigate('/admin/departments')}
          >
            <LuBuilding2 size={19} />
            <span>Phòng ban</span>
          </button>
        )}

        <button
          type="button"
          className={`mobile-bottom-nav-item ${['/leave', '/overtime', '/admin/history'].includes(location.pathname) ? 'active' : ''}`}
          onClick={() => navigate(isSuperAdmin ? '/admin/history' : '/leave')}
        >
          <LuFileText size={19} />
          <span>{isSuperAdmin ? 'Nhật ký' : 'Đơn từ'}</span>
        </button>

        <button
          type="button"
          className={`mobile-bottom-nav-item ${['/employee/salary', '/admin/salary'].includes(location.pathname) ? 'active' : ''}`}
          onClick={() => navigate(isSuperAdmin || isAccountingManager ? '/admin/salary' : '/employee/salary')}
        >
          <LuDollarSign size={19} />
          <span>{isSuperAdmin || isAccountingManager ? 'Bảng lương' : 'Phiếu lương'}</span>
        </button>

        <button
          type="button"
          className={`mobile-bottom-nav-item ${location.pathname === '/profile' ? 'active' : ''}`}
          onClick={() => navigate('/profile')}
        >
          <LuUser size={19} />
          <span>Hồ sơ</span>
        </button>
      </nav>

      {/* Floating AI HRM Assistant Widget (UC-08) */}
      <ChatbotWidget />
    </div>
  );
};

export default Layout;
