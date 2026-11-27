import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import {
  LuUsers, LuUserCheck, LuClock, LuFileText, LuCamera,
  LuTrendingUp, LuBuilding2, LuShieldCheck, LuBell,
  LuRefreshCw, LuChevronRight, LuTriangleAlert, LuSearch,
  LuSparkles, LuCircleCheck, LuFileWarning, LuSlidersHorizontal,
  LuFileCheck, LuDollarSign
} from 'react-icons/lu';

const DEPT_COLORS = ['#2563eb', '#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899'];

const AdminDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { socket, realtimeAttendance = [] } = useSocket() || {};

  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isSuperAdmin = user?.role === 'admin';
  const isAccountingManager = user?.role === 'manager' && (deptName === 'Accounting' || deptName?.toLowerCase()?.includes('kế toán') || deptName?.toLowerCase()?.includes('accounting') || user?.permissions?.includes('manage_salary'));
  const isLineManager = user?.role === 'manager' && !isAccountingManager;

  const [stats, setStats] = useState(null);
  const [trendData, setTrendData] = useState([]);
  const [deptData, setDeptData] = useState([]);
  const [todayRecords, setTodayRecords] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [topLate, setTopLate] = useState([]);
  const [emotionStats, setEmotionStats] = useState([]);
  const [realtimeFeed, setRealtimeFeed] = useState([]);
  const [loading, setLoading] = useState(true);

  const [trendRange, setTrendRange] = useState(14); // 7, 14, 30 days
  const [bottomTab, setBottomTab] = useState('employees'); // 'employees' | 'attendance' | 'live'
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  useEffect(() => {
    fetchAllData();
  }, []);

  useEffect(() => {
    if (!socket || typeof socket.on !== 'function') return;
    const handleNew = (data) => {
      setRealtimeFeed((prev) => [
        { ...data, time: new Date().toLocaleTimeString('vi-VN'), id: Date.now() },
        ...prev.slice(0, 14),
      ]);
      fetchAllData();
    };
    socket.on('attendance:new', handleNew);
    return () => {
      if (typeof socket.off === 'function') {
        socket.off('attendance:new', handleNew);
      }
    };
  }, [socket]);

  const fetchAllData = async () => {
    try {
      const [overviewRes, trendRes, deptRes, todayRes, annRes, lateRes, emoRes, evtRes] = await Promise.all([
        api.get('/stats/overview'),
        api.get('/stats/attendance-trend'),
        api.get('/stats/department'),
        api.get('/attendance/today'),
        api.get('/announcements/active').catch(() => ({ data: [] })),
        api.get('/stats/top-late').catch(() => ({ data: [] })),
        api.get('/stats/emotion').catch(() => ({ data: [] })),
        api.get('/events').catch(() => ({ data: [] })),
      ]);
      setStats(overviewRes.data);
      setTrendData(trendRes.data || []);
      setDeptData(deptRes.data || []);
      setTodayRecords(todayRes.data?.records || []);
      setAnnouncements(annRes.data || []);
      setTopLate(lateRes.data || []);
      setEmotionStats(emoRes.data || []);
      setUpcomingEvents(Array.isArray(evtRes.data) ? evtRes.data : []);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Filtered trend data based on selected range (7, 14, 30 days)
  const displayedTrend = useMemo(() => {
    if (!trendData || trendData.length === 0) return [];
    const totalEmp = stats?.totalEmployees || 0;
    return trendData.slice(-trendRange).map((item) => ({
      ...item,
      absent: Math.max(0, totalEmp - (item.total || 0)),
    }));
  }, [trendData, trendRange, stats]);

  // Attendance summary metrics (On-Time %, Late %, Absent %)
  const attendanceMetrics = useMemo(() => {
    const totalEmp = stats?.totalEmployees || 0;
    const checkedIn = stats?.todayCheckedIn || 0;
    const onTimeToday = stats?.todayOnTime || 0;
    const lateToday = stats?.todayLate || 0;
    const absentToday = stats?.todayAbsent ?? Math.max(0, totalEmp - checkedIn);

    // Also compute 30-day average rates if today has 0 check-ins (e.g., early morning or weekend)
    const totalPeriodCheckins = displayedTrend.reduce((acc, d) => acc + (d.total || 0), 0);
    const totalPeriodOnTime = displayedTrend.reduce((acc, d) => acc + (d.onTime || 0), 0);
    const totalPeriodLate = displayedTrend.reduce((acc, d) => acc + (d.late || 0), 0);

    if (checkedIn > 0 && totalEmp > 0) {
      return {
        onTimeRate: ((onTimeToday / totalEmp) * 100).toFixed(1),
        lateRate: ((lateToday / totalEmp) * 100).toFixed(1),
        absentRate: ((absentToday / totalEmp) * 100).toFixed(1),
        onTimeCount: onTimeToday,
        lateCount: lateToday,
        absentCount: absentToday,
        modeLabel: 'Hôm nay',
      };
    }

    if (totalPeriodCheckins > 0) {
      const onTimePct = ((totalPeriodOnTime / totalPeriodCheckins) * 100).toFixed(1);
      const latePct = ((totalPeriodLate / totalPeriodCheckins) * 100).toFixed(1);
      const activeDays = displayedTrend.filter((d) => d.total > 0).length || 1;
      const expectedTotal = activeDays * Math.max(totalEmp, 1);
      const absentPct = Math.max(0, ((expectedTotal - totalPeriodCheckins) / expectedTotal) * 100).toFixed(1);
      return {
        onTimeRate: onTimePct,
        lateRate: latePct,
        absentRate: absentPct,
        onTimeCount: totalPeriodOnTime,
        lateCount: totalPeriodLate,
        absentCount: absentToday,
        modeLabel: `Trung bình ${trendRange} ngày`,
      };
    }

    return {
      onTimeRate: '0.0',
      lateRate: '0.0',
      absentRate: totalEmp > 0 ? '100.0' : '0.0',
      onTimeCount: 0,
      lateCount: 0,
      absentCount: absentToday,
      modeLabel: 'Hôm nay',
    };
  }, [stats, displayedTrend, trendRange]);

  // Department distribution for Semi-Donut Chart
  const deptDistribution = useMemo(() => {
    const total = stats?.totalEmployees || deptData.reduce((s, d) => s + (d.totalEmployees || 0), 0) || 1;
    const items = deptData
      .filter((d) => d.totalEmployees > 0)
      .map((d, idx) => ({
        name: d.department,
        value: d.totalEmployees,
        checkedIn: d.checkedIn || 0,
        pct: Math.round((d.totalEmployees / total) * 1000) / 10,
        color: DEPT_COLORS[idx % DEPT_COLORS.length],
      }));
    if (items.length === 0) {
      return [{ name: 'Chưa phân bổ', value: stats?.totalEmployees || 1, pct: 100, color: '#2563eb' }];
    }
    return items;
  }, [deptData, stats]);

  // Contract breakdown percentages
  const contractInfo = useMemo(() => {
    const cb = stats?.contractBreakdown || { total: 0, permanent: 0, definite: 0, probation: 0 };
    const total = cb.total || 0;
    const permPct = total > 0 ? Math.round((cb.permanent / total) * 100) : 0;
    const defPct = total > 0 ? Math.round((cb.definite / total) * 100) : 0;
    const probPct = total > 0 ? Math.max(0, 100 - permPct - defPct) : 0;
    return {
      total,
      permanent: cb.permanent || 0,
      definite: cb.definite || 0,
      probation: cb.probation || 0,
      permPct,
      defPct,
      probPct,
    };
  }, [stats]);

  // Filtered employees / attendance list
  const recentEmployees = stats?.recentEmployees || [];
  const filteredEmployees = useMemo(() => {
    return recentEmployees.filter((emp) => {
      const matchSearch =
        !searchTerm ||
        emp.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.position?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchDept = deptFilter === 'all' || emp.departmentName === deptFilter;
      return matchSearch && matchDept;
    });
  }, [recentEmployees, searchTerm, deptFilter]);

  const filteredAttendance = useMemo(() => {
    return todayRecords.filter((rec) => {
      const empName = rec.userId?.name || '';
      const deptName = rec.userId?.department?.name || '';
      const matchSearch =
        !searchTerm ||
        empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        deptName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchDept = deptFilter === 'all' || deptName === deptFilter;
      return matchSearch && matchDept;
    });
  }, [todayRecords, searchTerm, deptFilter]);

  const faceRate = stats?.totalEmployees > 0
    ? Math.round(((stats?.faceRegistered || 0) / stats.totalEmployees) * 100)
    : 0;
  const attendanceRateToday = stats?.attendanceRate || 0;
  const totalPendingRequests = (stats?.pendingLeaves || 0) + (stats?.pendingRegularizations || 0) + (stats?.pendingOvertime || 0);

  const deptAttendanceDistribution = useMemo(() => {
    const total = Math.max(stats?.totalEmployees || 0, 1);
    const onTime = stats?.todayOnTime || 0;
    const late = stats?.todayLate || 0;
    const absent = stats?.todayAbsent ?? Math.max(0, (stats?.totalEmployees || 0) - (stats?.todayCheckedIn || 0));
    return [
      { name: 'Đúng giờ', value: onTime, pct: Math.round((onTime / total) * 100), color: '#10b981' },
      { name: 'Đi muộn', value: late, pct: Math.round((late / total) * 100), color: '#f59e0b' },
      { name: 'Chưa chấm công', value: absent, pct: Math.max(0, 100 - Math.round((onTime / total) * 100) - Math.round((late / total) * 100)), color: '#64748b' },
    ];
  }, [stats]);

  const translateContractBadge = (type) => {
    if (!type) return { label: 'Đang làm việc', bg: 'rgba(16, 185, 129, 0.12)', color: '#059669' };
    if (type === 'Indefinite') return { label: 'Không thời hạn', bg: 'rgba(37, 99, 235, 0.12)', color: '#2563eb' };
    if (type === 'Probation') return { label: 'Thử việc', bg: 'rgba(245, 158, 11, 0.12)', color: '#d97706' };
    return { label: 'Có thời hạn', bg: 'rgba(16, 185, 129, 0.12)', color: '#059669' };
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '360px', gap: '12px', color: 'var(--text-secondary)' }}>
        <div className="spinner" style={{ width: '28px', height: '28px', borderWidth: '3px' }} />
        <span style={{ fontSize: '14px', fontWeight: 500 }}>Đang tải dữ liệu điều hành hệ thống...</span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '100%' }}>
      {/* Top Action & Context Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              {isSuperAdmin
                ? 'Dashboard Quản trị Hệ thống'
                : isAccountingManager
                  ? 'Dashboard Kế toán & Tiền lương'
                  : `Dashboard Phòng ban${deptName ? ` — ${deptName}` : ''}`}
            </h1>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '3px 10px',
                borderRadius: '999px',
                fontSize: '11.5px',
                fontWeight: 600,
                background: 'rgba(16, 185, 129, 0.1)',
                color: '#059669',
                border: '1px solid rgba(16, 185, 129, 0.25)',
              }}
            >
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
              {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={fetchAllData}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <LuRefreshCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() =>
              navigate(
                isSuperAdmin
                  ? '/admin/salary-config'
                  : isAccountingManager
                    ? '/admin/salary'
                    : '/leave'
              )
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--gradient-primary)',
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)',
            }}
          >
            {isSuperAdmin ? (
              <>
                <LuSlidersHorizontal size={14} />
                <span>Cấu hình quy tắc lương</span>
              </>
            ) : isAccountingManager ? (
              <>
                <LuDollarSign size={14} />
                <span>Quản lý kỳ lương</span>
              </>
            ) : (
              <>
                <LuFileCheck size={14} />
                <span>Duyệt đơn phòng ban</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 1. TOP ROW: 4 KPI CARDS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        {/* KPI 1: Tổng nhân viên / Nhân sự phòng ban */}
        <div
          onClick={() => navigate(isSuperAdmin ? '/admin/employees?tab=rbac' : '/admin/employees')}
          title={isSuperAdmin ? 'Quản lý tài khoản & phân quyền' : 'Xem danh sách nhân viên phòng ban'}
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '18px 20px',
            boxShadow: 'var(--shadow-sm)',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'rgba(79, 70, 229, 0.12)',
                color: '#4f46e5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LuUsers size={18} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {isSuperAdmin ? 'Tổng nhân viên' : `Nhân sự ${deptName ? `phòng ${deptName}` : 'phòng ban'}`}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {stats?.totalEmployees || 0}
            </span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#059669', background: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '999px' }}>
              100% Đang hoạt động
            </span>
          </div>
        </div>

        {/* KPI 2: Phòng ban (Super Admin) HOẶC Đơn từ chờ duyệt (Manager) */}
        {isSuperAdmin ? (
          <div
            onClick={() => navigate('/admin/departments')}
            title="Quản lý cơ cấu phòng ban & bổ nhiệm"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '18px 20px',
              boxShadow: 'var(--shadow-sm)',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(6, 182, 212, 0.12)',
                  color: '#0891b2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <LuBuilding2 size={18} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Phòng ban hoạt động
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
              <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {deptDistribution.length}
                <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  /{stats?.totalDepartments ?? deptData.length}
                </span>
              </span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#0891b2', background: 'rgba(6, 182, 212, 0.1)', padding: '2px 8px', borderRadius: '999px' }}>
                Có nhân sự trực thuộc
              </span>
            </div>
          </div>
        ) : (
          <div
            onClick={() => navigate('/leave')}
            title="Đi tới trang Duyệt đơn phòng ban"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '18px 20px',
              boxShadow: 'var(--shadow-sm)',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: totalPendingRequests > 0 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(6, 182, 212, 0.12)',
                  color: totalPendingRequests > 0 ? '#d97706' : '#0891b2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <LuFileCheck size={18} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Đơn từ chờ duyệt
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
              <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {totalPendingRequests}
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: totalPendingRequests > 0 ? '#d97706' : '#059669',
                  background: totalPendingRequests > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                  padding: '2px 8px',
                  borderRadius: '999px',
                }}
              >
                {totalPendingRequests > 0 ? 'Cần phê duyệt ngay' : `Phòng ${deptName || 'ban'} đã xử lý hết`}
              </span>
            </div>
          </div>
        )}

        {/* KPI 3: Nhân viên đang làm việc */}
        <div
          onClick={() => navigate('/admin/history')}
          title="Xem chi tiết giám sát chấm công hôm nay"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '14px',
            padding: '18px 20px',
            boxShadow: 'var(--shadow-sm)',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LuUserCheck size={18} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Nhân viên đang làm việc
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {stats?.todayCheckedIn || 0}
              <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-muted)' }}>
                /{stats?.totalEmployees || 0}
              </span>
            </span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb', background: 'rgba(37, 99, 235, 0.1)', padding: '2px 8px', borderRadius: '999px' }}>
              {attendanceRateToday}% có mặt hôm nay
            </span>
          </div>
        </div>

        {/* KPI 4: Quỹ lương tháng (Super Admin / Accounting Manager) HOẶC Face ID đã kích hoạt (Line Manager) */}
        {isSuperAdmin || isAccountingManager ? (
          <div
            onClick={() => navigate('/admin/salary')}
            title="Đi tới trang Quản lý & Báo cáo tổng hợp bảng lương"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(245, 158, 11, 0.12)',
                  color: '#d97706',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <LuDollarSign size={18} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Quỹ lương tháng này
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '23px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {stats?.totalSalaryFund > 0
                  ? `${Math.round(stats.totalSalaryFund / 1000000).toLocaleString('vi-VN')} tr`
                  : '0 ₫'}
              </span>
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: stats?.totalSalaryFund > 0 ? '#059669' : '#d97706',
                  background: stats?.totalSalaryFund > 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                  padding: '2px 8px',
                  borderRadius: '999px',
                }}
              >
                {stats?.totalSalaryFund > 0 ? 'Đã tổng hợp lương' : 'Xem kỳ lương →'}
              </span>
            </div>
          </div>
        ) : (
          <div
            onClick={() => navigate('/admin/employees')}
            title="Xem danh sách nhân sự & trạng thái Face ID phòng ban"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(99, 102, 241, 0.12)',
                  color: '#4f46e5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <LuSparkles size={18} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Face ID đã kích hoạt
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
              <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                {stats?.faceRegistered || 0}
                <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  /{stats?.totalEmployees || 0}
                </span>
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: faceRate >= 80 ? '#059669' : '#4f46e5',
                  background: faceRate >= 80 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(99, 102, 241, 0.1)',
                  padding: '2px 8px',
                  borderRadius: '999px',
                }}
              >
                {faceRate}% đã đăng ký
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 2. MAIN TWO-COLUMN GRID (LEFT: CENTER CHART + EMPLOYEES TABLE, RIGHT: 3 STACKED CARDS) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.85fr) minmax(320px, 1fr)',
          gap: '18px',
          alignItems: 'start',
        }}
        className="admin-bento-grid"
      >
        {/* LEFT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
          {/* CENTER CARD: Biểu đồ Tổng quan Chấm công */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {/* Card Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Biểu đồ Tổng quan Chấm công
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Thống kê tỷ lệ đúng giờ, đi muộn và vắng mặt ({attendanceMetrics.modeLabel})
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {[
                  { days: 7, label: '7 ngày' },
                  { days: 14, label: '14 ngày' },
                  { days: 30, label: '30 ngày' },
                ].map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setTrendRange(opt.days)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: trendRange === opt.days ? 600 : 500,
                      border: trendRange === opt.days ? '1px solid #2563eb' : '1px solid var(--border-color)',
                      background: trendRange === opt.days ? 'rgba(37, 99, 235, 0.08)' : 'var(--bg-secondary)',
                      color: trendRange === opt.days ? '#2563eb' : 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Inline Summary Metrics Strip (Matching Reference Image Layout) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '16px',
                marginBottom: '18px',
                paddingBottom: '16px',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <span style={{ width: '4px', height: '14px', borderRadius: '2px', background: '#10b981', display: 'inline-block' }} />
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Đúng giờ (Chuyên cần)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                  <span style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {attendanceMetrics.onTimeRate}%
                  </span>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    ({attendanceMetrics.onTimeCount} lượt)
                  </span>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <span style={{ width: '4px', height: '14px', borderRadius: '2px', background: '#6366f1', display: 'inline-block' }} />
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Tỷ lệ đi muộn</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                  <span style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {attendanceMetrics.lateRate}%
                  </span>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    ({attendanceMetrics.lateCount} lượt)
                  </span>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <span style={{ width: '4px', height: '14px', borderRadius: '2px', background: '#06b6d4', display: 'inline-block' }} />
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Tỷ lệ vắng mặt</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                  <span style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {attendanceMetrics.absentRate}%
                  </span>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    ({stats?.todayAbsent || 0} hôm nay)
                  </span>
                </div>
              </div>
            </div>

            {/* Smooth Multi-Series Chart */}
            <div style={{ width: '100%', height: 245 }}>
              <ResponsiveContainer>
                <AreaChart data={displayedTrend} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradOnTime" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradLate" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" />
                  <XAxis
                    dataKey="label"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      boxShadow: 'var(--shadow-md)',
                      padding: '10px 14px',
                    }}
                    itemStyle={{ color: 'var(--text-primary)', fontSize: '12px', padding: '2px 0' }}
                    labelStyle={{ color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="onTime"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#gradOnTime)"
                    name="Đúng giờ"
                  />
                  <Area
                    type="monotone"
                    dataKey="late"
                    stroke="#6366f1"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#gradLate)"
                    name="Đi muộn"
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#06b6d4"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fillOpacity={1}
                    fill="url(#gradTotal)"
                    name="Tổng có mặt"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* BOTTOM LEFT CARD: Nhân viên mới & Hoạt động điểm danh */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {/* Header with Tabs + Search & Filter */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { id: 'employees', label: `Nhân sự & Nhân viên mới (${recentEmployees.length})` },
                  { id: 'attendance', label: `Điểm danh hôm nay (${todayRecords.length})` },
                  { id: 'live', label: `Sự kiện AI (${realtimeFeed.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBottomTab(t.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: bottomTab === t.id ? 700 : 500,
                      border: bottomTab === t.id ? '1px solid rgba(37, 99, 235, 0.3)' : '1px solid transparent',
                      background: bottomTab === t.id ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
                      color: bottomTab === t.id ? '#2563eb' : 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {isSuperAdmin && (
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    style={{
                      height: '34px',
                      padding: '0 10px',
                      borderRadius: '999px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      fontSize: '12px',
                      fontWeight: 500,
                      outline: 'none',
                    }}
                  >
                    <option value="all">Tất cả phòng ban</option>
                    {deptData.map((d) => (
                      <option key={d.department} value={d.department}>
                        {d.department}
                      </option>
                    ))}
                  </select>
                )}

                <div style={{ position: 'relative' }}>
                  <LuSearch
                    size={14}
                    style={{
                      position: 'absolute',
                      left: '11px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Tìm nhân viên, vị trí..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                      height: '34px',
                      padding: '0 12px 0 32px',
                      borderRadius: '999px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      width: '185px',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* TAB 1: NHÂN VIÊN MỚI & HỒ SƠ NHÂN SỰ */}
            {bottomTab === 'employees' && (
              <div style={{ overflowX: 'auto' }}>
                {filteredEmployees.length === 0 ? (
                  <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                    Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Họ và tên
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Chức danh
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Phòng ban
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Quản lý trực tiếp
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'right', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Trạng thái HĐ
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map((emp) => {
                        const badge = translateContractBadge(emp.contractType);
                        return (
                          <tr key={emp._id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div
                                  style={{
                                    width: '34px',
                                    height: '34px',
                                    borderRadius: '50%',
                                    background: 'linear-gradient(135deg, #2563eb, #6366f1)',
                                    color: '#ffffff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontWeight: 700,
                                    fontSize: '13px',
                                    flexShrink: 0,
                                  }}
                                >
                                  {emp.name?.charAt(0)?.toUpperCase() || 'N'}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
                                    {emp.name}
                                  </div>
                                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                    {emp.email}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                              {typeof emp.position === 'object'
                                ? (emp.position?.name || 'Chưa cập nhật')
                                : (emp.position && !/^[0-9a-fA-F]{24}$/.test(String(emp.position)) ? emp.position : 'Chưa cập nhật')}
                            </td>
                            <td style={{ padding: '12px' }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '12.5px' }}>
                                {emp.departmentName}
                              </span>
                            </td>
                            <td style={{ padding: '12px', color: 'var(--text-secondary)', fontSize: '12.5px' }}>
                              {emp.managerName}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '4px 10px',
                                  borderRadius: '999px',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  background: badge.bg,
                                  color: badge.color,
                                }}
                              >
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 2: ĐIỂM DANH HÔM NAY */}
            {bottomTab === 'attendance' && (
              <div style={{ overflowX: 'auto' }}>
                {filteredAttendance.length === 0 ? (
                  <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                    Chưa có lượt chấm công nào được ghi nhận trong ngày hôm nay.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Nhân sự
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Phòng ban
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Giờ vào
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Giờ ra
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Phương thức
                        </th>
                        <th style={{ padding: '10px 12px', textAlign: 'right', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Trạng thái
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAttendance.slice(0, 8).map((rec) => {
                        const deptLabel =
                          typeof rec.userId?.department === 'object'
                            ? rec.userId?.department?.name
                            : 'Phòng chuyên môn';
                        const isLate = rec.status === 'late';
                        return (
                          <tr key={rec._id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {rec.userId?.name || 'N/A'}
                            </td>
                            <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>
                              {deptLabel || 'Chưa phân bổ'}
                            </td>
                            <td style={{ padding: '12px', fontWeight: 600, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                              {rec.checkIn
                                ? new Date(rec.checkIn).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                                : '—'}
                            </td>
                            <td style={{ padding: '12px', fontWeight: 600, color: '#2563eb', fontVariantNumeric: 'tabular-nums' }}>
                              {rec.checkOut
                                ? new Date(rec.checkOut).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                                : 'Đang làm việc'}
                            </td>
                            <td style={{ padding: '12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span
                                  style={{
                                    fontSize: '11.5px',
                                    fontWeight: 600,
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    background: 'rgba(37, 99, 235, 0.08)',
                                    color: '#2563eb',
                                  }}
                                >
                                  {rec.method === 'face' ? 'Face ID' : 'QR Code'}
                                </span>
                                {rec.emotion && (() => {
                                  const emoMap = {
                                    happy: { emoji: '😀', label: 'Vui vẻ', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' },
                                    neutral: { emoji: '😐', label: 'Bình tĩnh', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)' },
                                    surprise: { emoji: '😲', label: 'Hứng khởi', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' },
                                    sad: { emoji: '😢', label: 'Mệt mỏi', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)' },
                                    angry: { emoji: '😠', label: 'Căng thẳng', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' },
                                    fear: { emoji: '😨', label: 'Lo âu', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)' },
                                    disgust: { emoji: '🤢', label: 'Khó chịu', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)' }
                                  };
                                  const emo = emoMap[rec.emotion];
                                  if (!emo) return null;
                                  return (
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        padding: '3px 7px',
                                        borderRadius: '6px',
                                        background: emo.bg,
                                        color: emo.color,
                                      }}
                                    >
                                      {emo.emoji} {emo.label}
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right' }}>
                              <span
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  padding: '4px 10px',
                                  borderRadius: '999px',
                                  background: isLate ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                                  color: isLate ? '#d97706' : '#059669',
                                }}
                              >
                                {isLate ? 'Đi muộn' : 'Đúng giờ'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 3: SỰ KIỆN AI REALTIME */}
            {bottomTab === 'live' && (
              <div>
                {realtimeFeed.length === 0 ? (
                  <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                    Đang lắng nghe sự kiện nhận diện khuôn mặt AI trực tiếp từ trạm chấm công...
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {realtimeFeed.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              background: (item.type ? item.type === 'check-in' : !item.checkOut) ? '#10b981' : '#2563eb',
                            }}
                          />
                          <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                            {item.attendance?.userId?.name || item.userId?.name || 'Nhân viên'}
                          </strong>
                          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                            vừa {(item.type ? item.type === 'check-in' : !item.checkOut) ? 'Check-in' : 'Check-out'} qua AI Camera
                            {(item.attendance?.emotion || item.emotion) && (() => {
                              const emoLabels = {
                                happy: ' • 😀 Vui vẻ',
                                neutral: ' • 😐 Bình tĩnh',
                                surprise: ' • 😲 Hứng khởi',
                                sad: ' • 😢 Mệt mỏi',
                                angry: ' • 😠 Căng thẳng',
                                fear: ' • 😨 Lo âu',
                                disgust: ' • 🤢 Khó chịu'
                              };
                              return emoLabels[item.attendance?.emotion || item.emotion] || '';
                            })()}
                          </span>
                        </div>
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {item.time}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: 3 COHESIVE ENTERPRISE CARDS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
          {/* RIGHT CARD 1: Chỉ số Sinh trắc học AI & Chuyên cần */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Chỉ số Chấm công AI & Chuyên cần
              </h3>
              <LuSparkles size={16} color="#4f46e5" />
            </div>

            {/* Dual visual bars inspired by Reference Card 1 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  <span>Face ID kích hoạt</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{faceRate}%</strong>
                </div>
                <div
                  style={{
                    height: '28px',
                    borderRadius: '8px',
                    background: 'rgba(79, 70, 229, 0.12)',
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(faceRate, 8)}%`,
                      height: '100%',
                      borderRadius: '8px',
                      background: 'repeating-linear-gradient(135deg, #6366f1, #6366f1 8px, #4f46e5 8px, #4f46e5 16px)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  <span>Chuyên cần hôm nay</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{attendanceRateToday}%</strong>
                </div>
                <div
                  style={{
                    height: '28px',
                    borderRadius: '8px',
                    background: 'rgba(6, 182, 212, 0.12)',
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(attendanceRateToday, 8)}%`,
                      height: '100%',
                      borderRadius: '8px',
                      background: 'repeating-linear-gradient(135deg, #06b6d4, #06b6d4 8px, #0891b2 8px, #0891b2 16px)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                  <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>{faceRate}%</span>
                  <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#4f46e5' }}>
                    ({stats?.faceRegistered || 0}/{stats?.totalEmployees || 0} nhân sự)
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Nhân viên đã đăng ký dữ liệu sinh trắc học khuôn mặt Face ID
                </div>
              </div>

              <div
                onClick={() => navigate(isSuperAdmin ? '/admin/history' : '/leave')}
                title={isSuperAdmin ? 'Đi tới trang Báo cáo & Nhật ký chấm công' : 'Đi tới trang Quản lý & Phê duyệt đơn từ'}
                style={{
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: '10px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                  <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {totalPendingRequests} đơn
                  </span>
                  <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#0891b2' }}>
                    Đơn từ chờ phê duyệt
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {isSuperAdmin
                    ? 'Tổng số đơn xin nghỉ phép / giải trình / OT đang chờ xử lý toàn công ty'
                    : `Tổng số đơn nghỉ phép, giải trình, OT chờ duyệt của phòng ${deptName || 'ban'}`}
                </div>
              </div>

              {/* AI Emotion Summary Strip (7 days) */}
              <div
                style={{
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: '10px',
                }}
              >
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>Phân tích Cảm xúc AI (7 ngày qua)</span>
                  <span style={{ fontSize: '10.5px', color: '#6366f1', fontWeight: 600 }}>DeepFace Emotion</span>
                </div>
                {emotionStats.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {emotionStats.map((emo) => (
                      <span
                        key={emo.name}
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: `${emo.color}18`,
                          color: emo.color,
                          border: `1px solid ${emo.color}35`,
                        }}
                      >
                        {emo.name}: <strong>{emo.value}</strong> lượt
                      </span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Chưa có dữ liệu cảm xúc trong 7 ngày gần nhất.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT CARD 2: Cơ cấu nhân sự theo Phòng ban (Super Admin) HOẶC Tình trạng Chuyên cần Phòng ban (Manager) */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {isSuperAdmin ? 'Cơ cấu Nhân sự Phòng ban' : `Chuyên cần Phòng ${deptName || 'ban'} Hôm nay`}
              </h3>
              <span
                onClick={() => navigate(isSuperAdmin ? '/admin/departments' : '/admin/history')}
                style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb', cursor: 'pointer' }}
              >
                Chi tiết
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', alignItems: 'center', gap: '10px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(isSuperAdmin ? deptDistribution.slice(0, 4) : deptAttendanceDistribution).map((d) => (
                  <div key={d.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12.5px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                      <span style={{ width: '6px', height: '14px', borderRadius: '3px', background: d.color, flexShrink: 0 }} />
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {d.pct}%
                      </span>
                      <strong style={{ color: 'var(--text-primary)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {d.name}
                      </strong>
                    </div>
                    {!isSuperAdmin && (
                      <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)' }}>
                        {d.value} NV
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div style={{ position: 'relative', width: '100%', height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ResponsiveContainer width="100%" height={120}>
                  <PieChart>
                    <Pie
                      data={
                        isSuperAdmin
                          ? deptDistribution
                          : deptAttendanceDistribution.some((item) => item.value > 0)
                            ? deptAttendanceDistribution.filter((item) => item.value > 0)
                            : [{ name: 'Trống', value: 1, color: '#334155' }]
                      }
                      cx="50%"
                      cy="80%"
                      startAngle={180}
                      endAngle={0}
                      innerRadius={44}
                      outerRadius={60}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="none"
                    >
                      {(isSuperAdmin
                        ? deptDistribution
                        : deptAttendanceDistribution.some((item) => item.value > 0)
                          ? deptAttendanceDistribution.filter((item) => item.value > 0)
                          : [{ color: '#334155' }]
                      ).map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div
                  style={{
                    position: 'absolute',
                    bottom: '12px',
                    textAlign: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                    {stats?.totalEmployees || 0}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Nhân sự
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT CARD 3: Trạng thái Hợp đồng & Cảnh báo hệ thống */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Trạng thái Hợp đồng & Cảnh báo
              </h3>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Tổng HĐ: <strong style={{ color: 'var(--text-primary)', fontSize: '14px' }}>{contractInfo.total}</strong>
              </span>
            </div>

            {/* 3-Segment Horizontal Progress Bar (Matching Reference Employee Status Card) */}
            <div style={{ marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                <span>{contractInfo.permPct}%</span>
                <span>{contractInfo.defPct}%</span>
                <span>{contractInfo.probPct}%</span>
              </div>
              <div style={{ display: 'flex', gap: '4px', height: '10px', width: '100%', borderRadius: '999px', overflow: 'hidden', background: 'var(--bg-secondary)' }}>
                <div style={{ flex: Math.max(contractInfo.permPct, 8), background: '#6366f1', borderRadius: '999px' }} />
                <div style={{ flex: Math.max(contractInfo.defPct, 8), background: '#06b6d4', borderRadius: '999px' }} />
                <div style={{ flex: Math.max(contractInfo.probPct, 8), background: '#f43f5e', borderRadius: '999px' }} />
              </div>
            </div>

            {/* Breakdown Rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid var(--border-color)' }}>
              {[
                { label: 'Không xác định thời hạn', count: contractInfo.permanent, pct: contractInfo.permPct, color: '#6366f1' },
                { label: 'Xác định thời hạn (1-3 năm)', count: contractInfo.definite, pct: contractInfo.defPct, color: '#06b6d4' },
                { label: 'Hợp đồng thử việc', count: contractInfo.probation, pct: contractInfo.probPct, color: '#f43f5e' },
              ].map((row) => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ width: '6px', height: '12px', borderRadius: '3px', background: row.color }} />
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{row.label}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontVariantNumeric: 'tabular-nums' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{row.count}</strong>
                    <span style={{ color: 'var(--text-muted)', width: '34px', textAlign: 'right' }}>{row.pct}%</span>
                  </div>
                </div>
              ))}
            </div>

            {/* System Alerts & Top Late Warnings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <LuTriangleAlert size={14} color="#d97706" />
                <span>Cảnh báo hệ thống & Đi muộn tháng này</span>
              </div>

              {topLate.length > 0 ? (
                topLate.slice(0, 3).map((item, idx) => {
                  const deptLabel =
                    typeof item.user?.department === 'object'
                      ? item.user?.department?.name
                      : item.user?.position || 'Nhân viên';
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.user?.name}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {deptLabel || 'Phòng chuyên môn'}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: 700,
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: 'rgba(245, 158, 11, 0.14)',
                          color: '#d97706',
                          flexShrink: 0,
                        }}
                      >
                        Đi muộn {item.lateCount} lần
                      </span>
                    </div>
                  );
                })
              ) : (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.08)',
                    color: '#059669',
                    fontSize: '12px',
                    fontWeight: 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <LuCircleCheck size={15} />
                  <span>Không có cảnh báo vi phạm chuyên cần trong tháng.</span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT CARD 4: Bảng tin Nội bộ & Lịch sự kiện công ty */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '20px 22px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                <LuBell size={16} color="#2563eb" />
                <span>Bảng tin & Lịch làm việc</span>
              </h3>
              <div style={{ display: 'flex', gap: '10px' }}>
                <span
                  onClick={() => navigate('/calendar')}
                  style={{ fontSize: '12px', fontWeight: 600, color: '#0891b2', cursor: 'pointer' }}
                >
                  Lịch công ty
                </span>
                <span
                  onClick={() => navigate('/admin/announcements')}
                  style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb', cursor: 'pointer' }}
                >
                  Bảng tin →
                </span>
              </div>
            </div>

            {/* Active Announcements */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: upcomingEvents.length > 0 ? '12px' : 0 }}>
              {announcements.length > 0 ? (
                announcements.slice(0, 3).map((ann) => (
                  <div
                    key={ann._id}
                    onClick={() => navigate('/admin/announcements')}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                      <strong style={{ fontSize: '12.5px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        📢 {ann.title}
                      </strong>
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 600,
                          padding: '1px 7px',
                          borderRadius: '999px',
                          background: (!ann.department || ann.department === 'All') ? 'rgba(37, 99, 235, 0.12)' : 'rgba(139, 92, 246, 0.12)',
                          color: (!ann.department || ann.department === 'All') ? '#2563eb' : '#8b5cf6',
                          flexShrink: 0,
                        }}
                      >
                        {(!ann.department || ann.department === 'All') ? 'Toàn công ty' : `Phòng ${ann.department}`}
                      </span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4 }}>
                      {ann.content}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '8px 0' }}>
                  Chưa có bản tin nội bộ nào đang hiển thị.
                </div>
              )}
            </div>

            {/* Upcoming Work Schedule Events */}
            {upcomingEvents.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Sự kiện & Lịch công tác</span>
                  <span onClick={() => navigate('/calendar')} style={{ color: '#2563eb', cursor: 'pointer', fontSize: '11px' }}>Xem lịch →</span>
                </div>
                {upcomingEvents.slice(0, 3).map((evt) => (
                  <div
                    key={evt._id}
                    onClick={() => navigate('/calendar')}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      background: 'rgba(37, 99, 235, 0.06)',
                      border: '1px solid rgba(37, 99, 235, 0.18)',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      📅 {evt.title}
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#2563eb', flexShrink: 0, marginLeft: '8px' }}>
                      {evt.date ? new Date(evt.date).toLocaleDateString('vi-VN') : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Grid Media Query */}
      <style>{`
        @media (max-width: 1120px) {
          .admin-bento-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
};

export default AdminDashboard;
