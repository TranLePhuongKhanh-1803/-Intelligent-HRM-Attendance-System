import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import {
  LuUsers, LuUserCheck, LuClock, LuBuilding2,
  LuRefreshCw, LuFileText, LuShieldCheck, LuBell,
  LuTriangleAlert, LuSearch, LuArrowUpRight, LuArrowDownRight,
  LuBriefcase, LuUserPlus, LuCalendar, LuAward, LuCamera,
  LuFileWarning, LuCheck, LuSparkles, LuHistory
} from 'react-icons/lu';

const DEPT_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

const safePositionText = (pos) => {
  if (!pos) return 'Chưa cập nhật';
  if (typeof pos === 'object') {
    return pos.name || pos.title || 'Chưa cập nhật';
  }
  const str = String(pos).trim();
  if (!str || /^[a-fA-F0-9]{24}$/.test(str)) {
    return 'Chưa cập nhật';
  }
  return str;
};

const HRDashboard = () => {
  const navigate = useNavigate();
  const { socket } = useSocket() || {};

  const [stats, setStats] = useState({
    totalEmployees: 0,
    activeEmployees: 0,
    probationEmployees: 0,
    newThisMonth: 0,
    todayCheckedIn: 0,
    todayOnTime: 0,
    todayLate: 0,
    todayAbsent: 0,
    pendingLeaves: 0,
    pendingRegularizations: 0,
    pendingOvertime: 0,
    pendingRecruitments: 0,
    approvedRecruitmentsWaitingOnboarding: 0,
    pendingRewards: 0,
    expiringContracts: 0,
    activeContractsCount: 0,
    faceRegistered: 0,
    faceNotRegistered: 0,
    departmentCount: 0,
    contractBreakdown: {
      permanent: 0,
      definite: 0,
      definite1Y: 0,
      definite3Y: 0,
      probation: 0,
      unassigned: 0
    },
    headcountTrend: [],
    attentionContracts: [],
    recentEmployees: [],
    recentHrActivities: []
  });

  const [deptData, setDeptData] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');

  const fetchAllData = useCallback(async () => {
    try {
      setLoading(true);
      const [overviewRes, deptRes, annRes, evtRes] = await Promise.all([
        api.get('/stats/overview'),
        api.get('/stats/department'),
        api.get('/announcements/active').catch(() => ({ data: [] })),
        api.get('/events').catch(() => ({ data: [] }))
      ]);

      setStats(prev => ({ ...prev, ...overviewRes.data }));
      setDeptData(Array.isArray(deptRes.data) ? deptRes.data : []);
      setAnnouncements(Array.isArray(annRes.data) ? annRes.data : []);
      setUpcomingEvents(Array.isArray(evtRes.data) ? evtRes.data : []);
    } catch (err) {
      console.error('Lỗi tải dữ liệu Dashboard Nhân sự:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  useEffect(() => {
    if (!socket || typeof socket.on !== 'function') return;
    const handleRefresh = () => fetchAllData();
    socket.on('attendance:new', handleRefresh);
    socket.on('attendance:CheckIn', handleRefresh);
    socket.on('attendance:CheckOut', handleRefresh);
    return () => {
      socket.off('attendance:new', handleRefresh);
      socket.off('attendance:CheckIn', handleRefresh);
      socket.off('attendance:CheckOut', handleRefresh);
    };
  }, [socket, fetchAllData]);

  // 1. Cơ cấu nhân sự theo phòng ban (Semi-Donut - chỉ hiển thị các phòng ban đang có nhân sự hoạt động)
  const deptDistribution = useMemo(() => {
    const total = deptData.reduce((sum, d) => sum + (d.totalEmployees || 0), 0) || stats.totalEmployees || 1;
    const allItems = deptData.map((d, idx) => ({
      name: d.department || 'Chưa phân phòng',
      count: d.totalEmployees || 0,
      present: (d.onTime || 0) + (d.late || 0),
      pct: Math.round(((d.totalEmployees || 0) / total) * 1000) / 10,
      color: DEPT_COLORS[idx % DEPT_COLORS.length]
    })).sort((a, b) => b.count - a.count);

    const activeItems = allItems.filter(item => item.count > 0);
    return {
      total: stats.totalEmployees || total,
      items: activeItems.length > 0 ? activeItems : allItems,
      allDeptsCount: allItems.length
    };
  }, [deptData, stats.totalEmployees]);

  // 2. Cơ cấu nhân sự theo loại hợp đồng
  const contractDistribution = useMemo(() => {
    const total = Math.max(stats.totalEmployees || 0, 1);
    const cb = stats.contractBreakdown || {};
    const permanent = cb.permanent || 0;
    const definite = cb.definite || 0;
    const probation = cb.probation ?? stats.probationEmployees ?? 0;
    const unassigned = Math.max(0, (stats.totalEmployees || 0) - (permanent + definite + probation));

    return {
      total: stats.totalEmployees || 0,
      permanent,
      definite,
      definite1Y: cb.definite1Y || 0,
      definite3Y: cb.definite3Y || 0,
      probation,
      unassigned,
      permanentPct: Math.round((permanent / total) * 100),
      definitePct: Math.round((definite / total) * 100),
      probationPct: Math.round((probation / total) * 100),
      unassignedPct: Math.max(0, 100 - Math.round((permanent / total) * 100) - Math.round((definite / total) * 100) - Math.round((probation / total) * 100))
    };
  }, [stats]);

  // 3. Lọc danh sách nhân viên mới
  const filteredEmployees = useMemo(() => {
    const list = stats.recentEmployees || [];
    return list.filter(emp => {
      const q = searchQuery.trim().toLowerCase();
      const posName = safePositionText(emp.position).toLowerCase();
      const empDept = emp.departmentName || emp.department || '';
      const empCode = emp.employeeCode || emp.employeeId || '';
      const matchQuery = !q ||
        emp.name?.toLowerCase().includes(q) ||
        empCode.toLowerCase().includes(q) ||
        posName.includes(q) ||
        empDept.toLowerCase().includes(q);
      const matchDept = deptFilter === 'ALL' || empDept === deptFilter;
      return matchQuery && matchDept;
    });
  }, [stats.recentEmployees, searchQuery, deptFilter]);

  // 4. Tổng số nghiệp vụ nhân sự đang chờ xử lý
  const totalPendingTasks = useMemo(() => {
    return (
      (stats.pendingLeaves || 0) +
      (stats.pendingRegularizations || 0) +
      (stats.pendingOvertime || 0) +
      (stats.pendingRecruitments || 0) +
      (stats.pendingRewards || 0)
    );
  }, [stats]);

  if (loading) {
    return (
      <div className="loading-spinner">
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '28px' }}>
      {/* Top Action & Context Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
              Dashboard Nhân sự
            </h2>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 10px',
              borderRadius: '9999px',
              background: 'rgba(99, 102, 241, 0.12)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              color: '#818cf8',
              fontSize: '0.72rem',
              fontWeight: 600
            }}>
              <LuBriefcase size={12} />
              HR Operations • {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            </span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Theo dõi tình hình nhân sự, cơ cấu tổ chức, hợp đồng lao động và các hoạt động quản lý nhân sự toàn công ty.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary"
            onClick={fetchAllData}
            style={{ height: '36px', padding: '0 14px', fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <LuRefreshCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => navigate('/admin/contracts')}
            style={{ height: '36px', padding: '0 14px', fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <LuFileText size={14} />
            <span>Hợp đồng lao động</span>
          </button>
          <button
            className="btn btn-primary"
            onClick={() => navigate('/admin/employees')}
            style={{ height: '36px', padding: '0 14px', fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <LuUserPlus size={14} />
            <span>Hồ sơ & Tiếp nhận NV</span>
          </button>
        </div>
      </div>

      {/* Main 12-Column Enterprise Grid Layout */}
      <div
        className="hr-dashboard-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '20px',
          alignItems: 'stretch'
        }}
      >
        {/* ==================== ROW 1: 4 KPI CARDS (3 cols each = 12 cols) ==================== */}

        {/* KPI 1: Tổng số nhân viên */}
        <div
          className="card"
          onClick={() => navigate('/admin/employees')}
          style={{
            gridColumn: 'span 3',
            padding: '20px 22px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '132px',
            cursor: 'pointer',
            transition: 'transform 0.15s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '50%',
              background: 'rgba(99, 102, 241, 0.14)', color: '#818cf8',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <LuUsers size={18} />
            </div>
            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Tổng số nhân viên
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '14px', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em' }}>
              {stats.totalEmployees.toLocaleString('vi-VN')}
            </div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '3px',
              fontSize: '0.76rem', fontWeight: 700, color: '#10b981',
              background: 'rgba(16, 185, 129, 0.12)', padding: '3px 8px', borderRadius: '999px'
            }}>
              +{stats.newThisMonth || 0} mới tháng này <LuArrowUpRight size={13} />
            </span>
          </div>
        </div>

        {/* KPI 2: Nhân viên đang làm việc */}
        <div
          className="card"
          onClick={() => navigate('/admin/history')}
          title="Xem chi tiết giám sát chấm công hôm nay"
          style={{
            gridColumn: 'span 3',
            padding: '20px 22px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '132px',
            cursor: 'pointer',
            transition: 'transform 0.15s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.14)', color: '#10b981',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <LuUserCheck size={18} />
            </div>
            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Nhân viên đang làm việc
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '14px', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em' }}>
              {stats.todayCheckedIn || 0}
              <span style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                /{stats.totalEmployees || 0}
              </span>
            </div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '3px',
              fontSize: '0.76rem', fontWeight: 700, color: '#06b6d4',
              background: 'rgba(6, 182, 212, 0.12)', padding: '3px 8px', borderRadius: '999px'
            }}>
              {stats.totalEmployees > 0 ? Math.round(((stats.todayCheckedIn || 0) / stats.totalEmployees) * 100) : 0}% có mặt hôm nay <LuArrowUpRight size={13} />
            </span>
          </div>
        </div>

        {/* KPI 3: Nhân viên thử việc */}
        <div
          className="card"
          onClick={() => navigate('/admin/contracts')}
          style={{
            gridColumn: 'span 3',
            padding: '20px 22px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '132px',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '50%',
              background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <LuClock size={18} />
            </div>
            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Nhân viên thử việc
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '14px', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em' }}>
              {(stats.probationEmployees || 0).toLocaleString('vi-VN')}
            </div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '3px',
              fontSize: '0.76rem', fontWeight: 700, color: '#f59e0b',
              background: 'rgba(245, 158, 11, 0.12)', padding: '3px 8px', borderRadius: '999px'
            }}>
              {contractDistribution.probationPct}% tổng nhân sự
            </span>
          </div>
        </div>

        {/* KPI 4: Hợp đồng sắp hết hạn */}
        <div
          className="card"
          onClick={() => navigate('/admin/contracts?tab=expiring')}
          style={{
            gridColumn: 'span 3',
            padding: '20px 22px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '132px',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '50%',
              background: stats.expiringContracts > 0 ? 'rgba(244, 63, 94, 0.14)' : 'rgba(16, 185, 129, 0.14)',
              color: stats.expiringContracts > 0 ? '#f43f5e' : '#10b981',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <LuFileWarning size={18} />
            </div>
            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Hợp đồng sắp hết hạn
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '14px', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em' }}>
              {(stats.expiringContracts || 0).toLocaleString('vi-VN')}
            </div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '3px',
              fontSize: '0.76rem', fontWeight: 700,
              color: stats.expiringContracts > 0 ? '#f43f5e' : '#10b981',
              background: stats.expiringContracts > 0 ? 'rgba(244, 63, 94, 0.12)' : 'rgba(16, 185, 129, 0.12)',
              padding: '3px 8px', borderRadius: '999px'
            }}>
              {stats.expiringContracts > 0 ? (
                <>Cần gia hạn (30 ngày) <LuArrowDownRight size={13} /></>
              ) : (
                <>Ổn định • {stats.activeContractsCount ?? stats.contractBreakdown?.total ?? 0} HĐ hiệu lực</>
              )}
            </span>
          </div>
        </div>

        {/* ==================== ROW 2: CHARTS & ANALYTICS AREA ==================== */}
        {/* LEFT/CENTER (8 cols): Biến động nhân sự theo thời gian */}
        <div
          className="card"
          style={{
            gridColumn: 'span 8',
            padding: '22px 24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Biến động nhân sự theo thời gian (6 tháng gần nhất)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Thống kê quy mô tổng nhân sự, nhân viên tiếp nhận mới và hợp đồng ký mới theo từng tháng
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  fontSize: '0.75rem', fontWeight: 600, padding: '5px 12px', borderRadius: '999px',
                  background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)'
                }}>
                  Dữ liệu thực tế từ Hồ sơ & Hợp đồng
                </span>
              </div>
            </div>

            {/* 3 Summary Metrics */}
            <div style={{ display: 'flex', gap: '36px', flexWrap: 'wrap', marginBottom: '18px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '4px' }}>
                  <span style={{ width: '4px', height: '12px', borderRadius: '2px', background: '#6366f1', display: 'inline-block' }} />
                  Quy mô hiện tại
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  {stats.totalEmployees} <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>nhân sự</span>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '4px' }}>
                  <span style={{ width: '4px', height: '12px', borderRadius: '2px', background: '#10b981', display: 'inline-block' }} />
                  Tiếp nhận mới (Tháng này)
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  +{stats.newThisMonth || 0} <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>nhân viên</span>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '4px' }}>
                  <span style={{ width: '4px', height: '12px', borderRadius: '2px', background: '#06b6d4', display: 'inline-block' }} />
                  Hợp đồng hiệu lực
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  {stats.activeContractsCount ?? stats.contractBreakdown?.total ?? 0} <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>hợp đồng</span>
                </div>
              </div>
            </div>
          </div>

          {/* Smooth Multi-Wave Area Chart */}
          <div style={{ width: '100%', height: '245px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.headcountTrend || []} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="hrGradTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="hrGradNew" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="hrGradContract" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" opacity={0.5} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    padding: '10px 14px',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  itemStyle={{ fontWeight: 600, padding: '2px 0' }}
                />
                <Area
                  type="monotone"
                  dataKey="totalHeadcount"
                  name="Tổng nhân sự"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  fill="url(#hrGradTotal)"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
                />
                <Area
                  type="monotone"
                  dataKey="newHires"
                  name="Nhân sự mới"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  fill="url(#hrGradNew)"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
                />
                <Area
                  type="monotone"
                  dataKey="newContracts"
                  name="Hợp đồng ký mới"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  fill="url(#hrGradContract)"
                  activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* RIGHT (4 cols): Cơ cấu nhân viên theo phòng ban & loại hợp đồng */}
        <div style={{ gridColumn: 'span 4', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Card: Cơ cấu nhân viên theo phòng ban (Semi-Donut) */}
          <div className="card" style={{ padding: '20px 22px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Cơ cấu nhân viên theo phòng ban
              </h3>
              <button
                onClick={() => navigate('/admin/employees')}
                style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                {deptDistribution.items.length} phòng ban →
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              {/* Legend list */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                {deptDistribution.items.slice(0, 5).map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <span style={{ width: '5px', height: '13px', borderRadius: '3px', background: item.color, display: 'inline-block' }} />
                      <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{item.name}</span>
                    </div>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>
                      {item.count} NV ({item.pct}%)
                    </span>
                  </div>
                ))}
                {deptDistribution.items.length === 0 && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Chưa có dữ liệu phòng ban</div>
                )}
              </div>

              {/* Semi-Donut Gauge */}
              <div style={{ width: '148px', height: '105px', position: 'relative', flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={deptDistribution.items.length > 0 ? deptDistribution.items : [{ name: 'Trống', count: 1, color: '#334155' }]}
                      cx="50%"
                      cy="82%"
                      startAngle={180}
                      endAngle={0}
                      innerRadius={44}
                      outerRadius={62}
                      paddingAngle={3}
                      dataKey="count"
                      stroke="none"
                    >
                      {(deptDistribution.items.length > 0 ? deptDistribution.items : [{ color: '#334155' }]).map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '11px', color: 'var(--text-primary)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{
                  position: 'absolute',
                  bottom: '8px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  textAlign: 'center',
                  pointerEvents: 'none'
                }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
                    {deptDistribution.total.toLocaleString('vi-VN')}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: '2px' }}>
                    Nhân viên
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card: Cơ cấu nhân viên theo loại hợp đồng */}
          <div className="card" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Cơ cấu theo loại hợp đồng
              </h3>
              <button
                onClick={() => navigate('/admin/contracts')}
                style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Chi tiết →
              </button>
            </div>

            {/* Segmented Horizontal Bar */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                <span>{contractDistribution.permanentPct}% Không thời hạn</span>
                <span>{contractDistribution.definitePct}% Xác định TH</span>
                <span>{contractDistribution.probationPct}% Thử việc</span>
              </div>
              <div style={{ display: 'flex', gap: '4px', height: '10px', width: '100%', borderRadius: '999px', overflow: 'hidden', background: 'var(--bg-secondary)' }}>
                <div style={{ width: `${Math.max(contractDistribution.permanentPct, 4)}%`, background: '#6366f1', borderRadius: '999px' }} />
                <div style={{ width: `${Math.max(contractDistribution.definitePct, 4)}%`, background: '#06b6d4', borderRadius: '999px' }} />
                <div style={{ width: `${Math.max(contractDistribution.probationPct, 4)}%`, background: '#f59e0b', borderRadius: '999px' }} />
                {contractDistribution.unassigned > 0 && (
                  <div style={{ width: `${Math.max(contractDistribution.unassignedPct, 4)}%`, background: '#64748b', borderRadius: '999px' }} />
                )}
              </div>
            </div>

            {/* Breakdown rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '5px', height: '13px', borderRadius: '3px', background: '#6366f1', display: 'inline-block' }} />
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Không xác định thời hạn</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-primary)' }}>{contractDistribution.permanent} NV</span>
                  <span style={{ color: 'var(--text-muted)', minWidth: '34px', textAlign: 'right' }}>{contractDistribution.permanentPct}%</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '5px', height: '13px', borderRadius: '3px', background: '#06b6d4', display: 'inline-block' }} />
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Xác định thời hạn (1-3 năm)</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-primary)' }}>{contractDistribution.definite} NV</span>
                  <span style={{ color: 'var(--text-muted)', minWidth: '34px', textAlign: 'right' }}>{contractDistribution.definitePct}%</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '5px', height: '13px', borderRadius: '3px', background: '#f59e0b', display: 'inline-block' }} />
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Hợp đồng thử việc</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-primary)' }}>{contractDistribution.probation} NV</span>
                  <span style={{ color: 'var(--text-muted)', minWidth: '34px', textAlign: 'right' }}>{contractDistribution.probationPct}%</span>
                </div>
              </div>

              {contractDistribution.unassigned > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ width: '5px', height: '13px', borderRadius: '3px', background: '#64748b', display: 'inline-block' }} />
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Chưa lập hợp đồng chính thức</span>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', fontWeight: 700 }}>
                    <span style={{ color: '#f59e0b' }}>{contractDistribution.unassigned} NV</span>
                    <span style={{ color: 'var(--text-muted)', minWidth: '34px', textAlign: 'right' }}>{contractDistribution.unassignedPct}%</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ==================== ROW 3: DATA & OPERATIONAL AREA ==================== */}
        {/* LEFT (7 cols): Danh sách nhân viên mới */}
        <div
          className="card"
          style={{
            gridColumn: 'span 7',
            padding: '22px 24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Danh sách nhân viên mới
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Hồ sơ nhân sự tiếp nhận gần đây, phòng ban, chức danh và trạng thái hợp đồng
                </p>
              </div>

              {/* Filter & Search Toolbar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  style={{
                    height: '34px',
                    padding: '0 10px',
                    borderRadius: '999px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="ALL">Tất cả phòng ban</option>
                  {deptDistribution.items.map((d, idx) => (
                    <option key={idx} value={d.name}>{d.name}</option>
                  ))}
                </select>

                <div style={{ position: 'relative' }}>
                  <LuSearch size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    placeholder="Tìm tên, chức danh..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      height: '34px',
                      padding: '0 12px 0 32px',
                      borderRadius: '999px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      width: '175px',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Employee Table */}
            <div className="table-container" style={{ maxHeight: '320px', overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nhân viên</th>
                    <th>Chức danh</th>
                    <th>Phòng ban</th>
                    <th>Loại hợp đồng</th>
                    <th style={{ textAlign: 'right' }}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}>
                        Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const posDisplay = safePositionText(emp.position);
                      return (
                        <tr
                          key={emp._id}
                          onClick={() => navigate('/admin/employees')}
                          style={{ cursor: 'pointer' }}
                        >
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{
                                width: '34px', height: '34px', borderRadius: '50%',
                                background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
                                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontWeight: 700, fontSize: '0.8rem', flexShrink: 0
                              }}>
                                {emp.name?.charAt(0)?.toUpperCase() || 'U'}
                              </div>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                                  {emp.name}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                  {emp.employeeCode || emp.employeeId || emp.email}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{
                            fontSize: '0.8125rem',
                            color: posDisplay === 'Chưa cập nhật' ? 'var(--text-muted)' : 'var(--text-secondary)',
                            fontStyle: posDisplay === 'Chưa cập nhật' ? 'italic' : 'normal',
                            fontWeight: 500
                          }}>
                            {posDisplay}
                          </td>
                          <td style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                            {emp.departmentName || emp.department || 'Chưa phân bổ'}
                          </td>
                          <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                            {(emp.contractType === 'Indefinite' || emp.contractType === 'Permanent') ? 'Không thời hạn' :
                              (emp.contractType === '3 Years' || emp.contractType === 'Definite_3Y') ? 'Xác định 3 năm' :
                              (emp.contractType === '1 Year' || emp.contractType === 'Definite_1Y') ? 'Xác định 1 năm' :
                              emp.contractType === 'Probation' ? 'Thử việc' :
                              emp.contractType === 'Freelance' ? 'Khoán việc' : 'Chưa gán HĐ'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 10px',
                              borderRadius: '999px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              background: emp.hasFaceRegistered ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                              color: emp.hasFaceRegistered ? '#10b981' : '#f59e0b'
                            }}>
                              {emp.hasFaceRegistered ? 'Đang làm việc' : 'Chưa có Face ID'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-color)', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            <span>Hiển thị {filteredEmployees.length} nhân sự mới nhất</span>
            <button
              onClick={() => navigate('/admin/employees')}
              style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer' }}
            >
              Quản lý toàn bộ hồ sơ nhân viên →
            </button>
          </div>
        </div>

        {/* RIGHT (5 cols): Hồ sơ/Nghiệp vụ chờ xử lý & Hợp đồng cần chú ý */}
        <div
          className="card"
          style={{
            gridColumn: 'span 5',
            padding: '22px 24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '16px'
          }}
        >
          {/* Section A: Hồ sơ hoặc nghiệp vụ nhân sự đang chờ xử lý */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Nghiệp vụ nhân sự chờ xử lý
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Các đơn từ, đề xuất và hồ sơ cần Trưởng phòng Nhân sự phê duyệt
                </p>
              </div>
              <span style={{
                padding: '3px 10px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700,
                background: totalPendingTasks > 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                color: totalPendingTasks > 0 ? '#f59e0b' : '#10b981'
              }}>
                {totalPendingTasks} chờ duyệt
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
              <button
                onClick={() => navigate('/leave')}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)', cursor: 'pointer', textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <LuFileText size={16} color="#6366f1" />
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>Đơn nghỉ & Giải trình</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Phê duyệt đơn từ</div>
                  </div>
                </div>
                <span style={{
                  fontSize: '0.8rem', fontWeight: 800,
                  color: (stats.pendingLeaves + stats.pendingRegularizations) > 0 ? '#f59e0b' : 'var(--text-muted)'
                }}>
                  {(stats.pendingLeaves || 0) + (stats.pendingRegularizations || 0)}
                </span>
              </button>

              <button
                onClick={() => navigate('/admin/recruitment')}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)', cursor: 'pointer', textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <LuUserPlus size={16} color="#10b981" />
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>Tuyển dụng & Tiếp nhận</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {stats.approvedRecruitmentsWaitingOnboarding || 0} chờ onboard
                    </div>
                  </div>
                </div>
                <span style={{
                  fontSize: '0.8rem', fontWeight: 800,
                  color: stats.pendingRecruitments > 0 ? '#10b981' : 'var(--text-muted)'
                }}>
                  {stats.pendingRecruitments || 0}
                </span>
              </button>

              <button
                onClick={() => navigate('/leave?tab=overtime')}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)', cursor: 'pointer', textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <LuClock size={16} color="#06b6d4" />
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>Làm thêm giờ (OT)</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Đơn OT chờ duyệt</div>
                  </div>
                </div>
                <span style={{
                  fontSize: '0.8rem', fontWeight: 800,
                  color: stats.pendingOvertime > 0 ? '#06b6d4' : 'var(--text-muted)'
                }}>
                  {stats.pendingOvertime || 0}
                </span>
              </button>

              <button
                onClick={() => navigate('/admin/rewards')}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)', cursor: 'pointer', textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <LuAward size={16} color="#f59e0b" />
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>Duyệt khen thưởng</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Thẩm định đề xuất</div>
                  </div>
                </div>
                <span style={{
                  fontSize: '0.8rem', fontWeight: 800,
                  color: stats.pendingRewards > 0 ? '#f59e0b' : 'var(--text-muted)'
                }}>
                  {stats.pendingRewards || 0}
                </span>
              </button>
            </div>
          </div>

          {/* Section B: Hợp đồng cần chú ý */}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Hợp đồng cần chú ý (60 ngày tới)
              </span>
              <button
                onClick={() => navigate('/admin/contracts?tab=expiring')}
                style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Xem tất cả →
              </button>
            </div>

            {(stats.attentionContracts || []).length === 0 ? (
              <div style={{
                padding: '12px 14px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', gap: '10px',
                fontSize: '0.78rem', color: 'var(--text-secondary)'
              }}>
                <LuCheck size={16} color="#10b981" />
                <span>Tất cả hợp đồng lao động đều đang trong thời hạn ổn định.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {stats.attentionContracts.slice(0, 3).map((c) => (
                  <div
                    key={c._id}
                    onClick={() => navigate('/admin/contracts?tab=expiring')}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.78rem'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {c.employeeName} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({c.departmentName})</span>
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {c.contractNumber} • Hết hạn {new Date(c.endDate).toLocaleDateString('vi-VN')}
                      </div>
                    </div>
                    <span style={{
                      padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700,
                      background: c.daysRemaining <= 15 ? 'rgba(244, 63, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                      color: c.daysRemaining <= 15 ? '#f43f5e' : '#f59e0b'
                    }}>
                      Còn {c.daysRemaining} ngày
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section C: Hoạt động nhân sự gần đây */}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Hoạt động nhân sự gần đây
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {(stats.recentHrActivities || []).slice(0, 3).map((act) => (
                <div
                  key={act.id}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    fontSize: '0.76rem', color: 'var(--text-secondary)', gap: '8px'
                  }}
                >
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{act.title}</strong> — {act.subtitle}
                  </div>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                    {(act.date || act.createdAt) ? new Date(act.date || act.createdAt).toLocaleDateString('vi-VN') : ''}
                  </span>
                </div>
              ))}
              {(stats.recentHrActivities || []).length === 0 && (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Chưa có hoạt động nhân sự mới phát sinh.
                </div>
              )}
            </div>
          </div>

          {/* Section D: Bảng tin nội bộ & Lịch sự kiện */}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Bảng tin nội bộ & Lịch sự kiện
              </span>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  onClick={() => navigate('/calendar')}
                  style={{ background: 'none', border: 'none', color: '#06b6d4', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  Lịch làm việc
                </button>
                <button
                  onClick={() => navigate('/admin/announcements')}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  Bảng tin →
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {announcements.slice(0, 2).map((ann) => (
                <div
                  key={ann._id}
                  onClick={() => navigate('/admin/announcements')}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    cursor: 'pointer',
                    fontSize: '0.76rem'
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>📢 {ann.title}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {ann.content}
                  </div>
                </div>
              ))}
              {upcomingEvents.slice(0, 2).map((evt) => (
                <div
                  key={evt._id}
                  onClick={() => navigate('/calendar')}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '7px 10px',
                    borderRadius: '8px',
                    background: 'rgba(99, 102, 241, 0.08)',
                    border: '1px solid rgba(99, 102, 241, 0.2)',
                    cursor: 'pointer',
                    fontSize: '0.76rem'
                  }}
                >
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>📅 {evt.title}</span>
                  <span style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 600 }}>
                    {evt.date ? new Date(evt.date).toLocaleDateString('vi-VN') : ''}
                  </span>
                </div>
              ))}
              {announcements.length === 0 && upcomingEvents.length === 0 && (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Chưa có bản tin hoặc sự kiện mới.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Responsive Breakpoints */}
      <style>{`
        @media (max-width: 1200px) {
          .hr-dashboard-grid > .card,
          .hr-dashboard-grid > div {
            grid-column: span 6 !important;
          }
        }
        @media (max-width: 768px) {
          .hr-dashboard-grid > .card,
          .hr-dashboard-grid > div {
            grid-column: span 12 !important;
          }
        }
      `}</style>
    </div>
  );
};

export default HRDashboard;

