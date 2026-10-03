import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  LuCalendar, 
  LuCheck, 
  LuX, 
  LuPlus, 
  LuSend, 
  LuClock, 
  LuFileText, 
  LuShieldAlert, 
  LuSearch, 
  LuShieldCheck,
  LuLayers
} from 'react-icons/lu';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import api from '../services/api';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

const LeaveManagement = () => {
  const { user } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  // Employee quota & form states
  const [stats, setStats] = useState({ total: 15, used: 0, remaining: 15, pending: 0 });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    startDate: '',
    endDate: '',
    leaveType: 'Annual Leave',
    isPaid: true,
    reason: '',
  });

  // Review Modal states (Admin & Manager)
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Confirmation dialogs
  const [confirmCancelDialog, setConfirmCancelDialog] = useState({ isOpen: false, leaveId: null });
  const [confirmReviewDialog, setConfirmReviewDialog] = useState({ isOpen: false, action: null });

  useEffect(() => {
    fetchLeaves();
  }, [user]);

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      setError('');
      let endpoint = '/leaves';
      if (user.role === 'employee') {
        endpoint = '/leaves/my';
      } else if (user.role === 'manager') {
        endpoint = '/leaves/department';
      }
      
      const res = await api.get(endpoint);
      if (user.role === 'employee') {
        setLeaves(res.data.leaves || []);
        if (res.data.stats) setStats(res.data.stats);
      } else {
        setLeaves(res.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải dữ liệu nghỉ phép');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    setCreateSubmitting(true);
    try {
      await api.post('/leaves', formData);
      setFormData({ startDate: '', endDate: '', leaveType: 'Annual Leave', isPaid: true, reason: '' });
      setShowCreateModal(false);
      await fetchLeaves();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi gửi đơn xin nghỉ phép');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!confirmCancelDialog.leaveId) return;
    try {
      await api.put(`/leaves/${confirmCancelDialog.leaveId}/cancel`);
      setConfirmCancelDialog({ isOpen: false, leaveId: null });
      await fetchLeaves();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi hủy đơn nghỉ phép');
    }
  };

  const executeReviewAction = async (status) => {
    if (!selectedLeave) return;
    setReviewSubmitting(true);
    try {
      await api.put(`/leaves/${selectedLeave._id}/status`, {
        status,
        comment: reviewComment
      });
      setShowReviewModal(false);
      setSelectedLeave(null);
      setReviewComment('');
      setConfirmReviewDialog({ isOpen: false, action: null });
      await fetchLeaves();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xử lý đơn nghỉ phép');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const formatLeaveTypeName = (type) => {
    switch (type) {
      case 'Annual Leave': return 'Nghỉ phép năm';
      case 'Sick Leave': return 'Nghỉ ốm';
      case 'Unpaid Leave': return 'Nghỉ không lương';
      case 'Late/Early Permission': return 'Xin đi trễ / Về sớm';
      case 'Other': return 'Khác';
      default: return type || 'Nghỉ phép';
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
  };

  // Filtered leaves
  const filteredLeaves = useMemo(() => {
    return leaves.filter((item) => {
      const matchSearch = 
        !searchTerm ||
        (item.user?.name && item.user.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.reason && item.reason.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.department && item.department.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchType = typeFilter === 'ALL' || item.leaveType === typeFilter;
      return matchSearch && matchStatus && matchType;
    });
  }, [leaves, searchTerm, statusFilter, typeFilter]);

  // Analytics
  const departmentData = useMemo(() => {
    if (!leaves || leaves.length === 0) return [];
    const counts = {};
    leaves.forEach(l => {
      const dep = l.department || 'Chưa phân bổ';
      counts[dep] = (counts[dep] || 0) + 1;
    });
    return Object.keys(counts).map(key => ({ name: key, count: counts[key] }));
  }, [leaves]);

  const leaveTypeData = useMemo(() => {
    if (!leaves || leaves.length === 0) return [];
    const counts = {};
    leaves.forEach(l => {
      const type = formatLeaveTypeName(l.leaveType);
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.keys(counts).map(key => ({ name: key, value: counts[key] }));
  }, [leaves]);

  const statusCounts = useMemo(() => {
    const total = leaves.length;
    const pending = leaves.filter(l => l.status === 'pending').length;
    const approved = leaves.filter(l => l.status === 'approved').length;
    const rejected = leaves.filter(l => l.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [leaves]);

  const columns = [
    ...(user.role !== 'employee' ? [{
      header: 'Nhân viên',
      key: 'employee',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{row.user?.name || 'Nhân viên'}</strong>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.department || 'Phòng ban'}</span>
        </div>
      )
    }] : []),
    {
      header: 'Loại nghỉ',
      key: 'leaveType',
      render: (row) => (
        <div>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
            {formatLeaveTypeName(row.leaveType)}
          </strong>
          <div style={{ fontSize: '11px', marginTop: '2px' }}>
            <span 
              style={{
                color: row.isPaid ? 'var(--status-success-text)' : 'var(--status-danger-text)',
                fontWeight: 600
              }}
            >
              {row.isPaid ? '● Hưởng lương' : '○ Không lương'}
            </span>
          </div>
        </div>
      )
    },
    {
      header: 'Thời gian nghỉ',
      key: 'dates',
      render: (row) => (
        <div style={{ fontSize: '13px' }}>
          <div style={{ fontVariantNumeric: 'tabular-nums' }}>
            <strong>{formatDate(row.startDate)}</strong> ➔ <strong>{formatDate(row.endDate)}</strong>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Tổng số: <strong style={{ color: 'var(--brand-primary)', fontVariantNumeric: 'tabular-nums' }}>{row.totalDays || 0} ngày</strong>
          </span>
        </div>
      )
    },
    {
      header: 'Lý do & Phản hồi',
      key: 'reason',
      render: (row) => (
        <div style={{ maxWidth: '280px', fontSize: '13px', color: 'var(--text-secondary)' }}>
          <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }} title={row.reason}>
            {row.reason || '—'}
          </div>
          {row.comment && (
            <div style={{ fontSize: '11px', color: 'var(--brand-primary)', marginTop: '2px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }} title={row.comment}>
              Phản hồi: {row.comment}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Trạng thái',
      key: 'status',
      render: (row) => <StatusBadge status={row.status} size="sm" />
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {user.role !== 'employee' && row.status === 'pending' && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '3px 10px', fontSize: '11px', height: '28px' }}
              onClick={() => {
                setSelectedLeave(row);
                setReviewComment('');
                setShowReviewModal(true);
              }}
            >
              Xét duyệt
            </button>
          )}

          {user.role === 'employee' && (row.status === 'pending' || (row.status === 'approved' && new Date(row.startDate) > new Date())) && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ padding: '3px 8px', fontSize: '11px', height: '28px' }}
              onClick={() => setConfirmCancelDialog({ isOpen: true, leaveId: row._id })}
            >
              Hủy đơn
            </button>
          )}

          {row.status !== 'pending' && user.role !== 'employee' && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '3px 8px', fontSize: '11px', height: '28px' }}
              onClick={() => {
                setSelectedLeave(row);
                setShowReviewModal(true);
              }}
            >
              Chi tiết
            </button>
          )}
        </div>
      )
    }
  ];

  // Integrated Filter Toolbar (48px height)
  const filterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input 
          type="text" 
          className="form-input" 
          placeholder="Tìm kiếm nhân viên, lý do..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
        />
      </div>

      <select 
        className="form-select" 
        value={statusFilter} 
        onChange={(e) => setStatusFilter(e.target.value)}
        style={{ width: 'auto', minWidth: '130px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="pending">Đang chờ duyệt</option>
        <option value="approved">Đã duyệt</option>
        <option value="rejected">Từ chối</option>
        <option value="cancelled">Đã hủy</option>
      </select>

      <select 
        className="form-select" 
        value={typeFilter} 
        onChange={(e) => setTypeFilter(e.target.value)}
        style={{ width: 'auto', minWidth: '140px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả loại nghỉ</option>
        <option value="Annual Leave">Phép năm</option>
        <option value="Sick Leave">Nghỉ ốm</option>
        <option value="Late/Early Permission">Xin đi trễ/về sớm</option>
        <option value="Unpaid Leave">Không lương</option>
        <option value="Other">Khác</option>
      </select>
    </div>
  );

  const actionButtons = user.role === 'employee' ? (
    <button 
      type="button"
      className="btn btn-primary"
      onClick={() => setShowCreateModal(true)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
    >
      <LuPlus size={14} />
      <span>Tạo đơn nghỉ phép</span>
    </button>
  ) : null;

  if (loading && leaves.length === 0) {
    return <LoadingState message="Đang tải dữ liệu nghỉ phép..." />;
  }

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. Page Header */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '12px',
          marginBottom: '16px'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <LuCalendar style={{ color: 'var(--brand-primary)' }} />
            {user.role === 'admin' ? 'Quản lý Nghỉ phép (Toàn công ty)' : user.role === 'manager' ? `Duyệt Nghỉ phép — ${user?.department?.name || 'Phòng ban'}` : 'Nghỉ phép của tôi'}
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            {user.role === 'employee' 
              ? 'Theo dõi quỹ phép năm, nộp đơn xin nghỉ phép và nhận phê duyệt trực tuyến.' 
              : 'Kiểm soát, thẩm định và phê duyệt các đơn xin nghỉ phép của cán bộ nhân viên.'}
          </p>
        </div>

        {user.role === 'employee' && (
          <button 
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
          >
            <LuPlus size={15} />
            <span>Tạo đơn xin nghỉ</span>
          </button>
        )}
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '6px', color: 'var(--status-danger-text)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <LuShieldAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Operational 1-Line Stat Strip */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
          gap: '12px',
          background: 'var(--bg-surface)', 
          border: '1px solid var(--border-subtle)', 
          borderRadius: '8px', 
          padding: '12px 16px',
          marginBottom: '16px'
        }}
      >
        {user.role === 'employee' ? (
          <>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Tổng quỹ phép năm
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.total || 15} ngày
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Phép đã sử dụng
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-warning-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.used || 0} ngày
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Phép còn lại
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.remaining || 0} ngày
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Đơn đang chờ duyệt
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.pending || 0} đơn
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Tổng số đơn nghỉ
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {statusCounts.total}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Chờ phê duyệt
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-warning-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {statusCounts.pending}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Đã chấp thuận
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {statusCounts.approved}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Đã từ chối
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-danger-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {statusCounts.rejected}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 3. Compact Analytics for Manager / Admin */}
      {user.role !== 'employee' && departmentData.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', marginBottom: '16px' }}>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '12px' }}>
              Phân bổ đơn theo phòng ban
            </div>
            <div style={{ width: '100%', height: '180px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" fontSize={11} stroke="var(--text-muted)" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} fontSize={11} stroke="var(--text-muted)" tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: 6, fontSize: '12px' }} />
                  <Bar dataKey="count" fill="var(--brand-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '12px' }}>
              Cơ cấu loại nghỉ phép
            </div>
            <div style={{ width: '100%', height: '180px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={leaveTypeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={65} innerRadius={35} label>
                    {leaveTypeData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: 6, fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 4. Dense Data Table */}
      <DataTable 
        columns={columns}
        data={filteredLeaves}
        loading={loading}
        filters={filterToolbar}
        actions={actionButtons}
        emptyTitle="Không có dữ liệu đơn nghỉ phép"
        emptyDescription="Không có bản ghi đơn nghỉ phép nào phù hợp với bộ lọc hiện tại."
      />

      {/* 5. Modal: Employee Create Leave */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => !createSubmitting && setShowCreateModal(false)}
        title="Tạo Đơn Xin Nghỉ Phép Mới"
        maxWidth="540px"
      >
        <form onSubmit={handleCreateLeave}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày bắt đầu <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                type="date" 
                className="form-input" 
                required 
                value={formData.startDate} 
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })} 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày kết thúc <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                type="date" 
                className="form-input" 
                required 
                value={formData.endDate} 
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })} 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại nghỉ phép
              </label>
              <select 
                className="form-select" 
                value={formData.leaveType} 
                onChange={(e) => setFormData({ ...formData, leaveType: e.target.value })}
              >
                <option value="Annual Leave">Nghỉ phép năm (Annual Leave)</option>
                <option value="Sick Leave">Nghỉ ốm (Sick Leave)</option>
                <option value="Late/Early Permission">Xin đi trễ / Về sớm</option>
                <option value="Unpaid Leave">Nghỉ không lương (Unpaid Leave)</option>
                <option value="Other">Khác (Other)</option>
              </select>
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Chế độ lương
              </label>
              <select 
                className="form-select" 
                value={formData.isPaid} 
                onChange={(e) => setFormData({ ...formData, isPaid: e.target.value === 'true' })}
              >
                <option value="true">Hưởng nguyên lương</option>
                <option value="false">Không hưởng lương</option>
              </select>
            </div>
          </div>

          {formData.leaveType === 'Late/Early Permission' && (
            <div style={{ padding: '8px 12px', background: 'var(--status-info-bg)', border: '1px solid var(--status-info-border)', borderRadius: '6px', fontSize: '12px', color: 'var(--brand-primary)', marginBottom: '14px' }}>
              ℹ️ <strong>Chính sách Đi trễ / Về sớm:</strong> Không trừ vào quỹ phép năm, làm căn cứ miễn trừ lỗi chuyên cần khi được duyệt.
            </div>
          )}

          <div style={{ marginBottom: '18px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Lý do chi tiết <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <textarea 
              className="form-input" 
              rows={3}
              required 
              placeholder="Nhập chi tiết lý do và kế hoạch bàn giao công việc..." 
              value={formData.reason} 
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowCreateModal(false)}
              disabled={createSubmitting}
              style={{ fontSize: '13px' }}
            >
              Hủy bỏ
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={createSubmitting}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
            >
              <LuSend size={14} />
              <span>{createSubmitting ? 'Đang gửi...' : 'Gửi đơn xin nghỉ'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Modal: Admin & Manager Review */}
      <Modal
        isOpen={showReviewModal}
        onClose={() => !reviewSubmitting && setShowReviewModal(false)}
        title="Thẩm định & Phê duyệt Đơn Nghỉ Phép"
        maxWidth="500px"
      >
        {selectedLeave && (
          <div>
            <div style={{ background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', padding: '14px', borderRadius: '6px', marginBottom: '16px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Cán bộ gửi:</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedLeave.user?.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Phòng ban:</span>
                <span>{selectedLeave.department || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Loại nghỉ:</span>
                <span>{formatLeaveTypeName(selectedLeave.leaveType)} ({selectedLeave.isPaid ? 'Có lương' : 'Không lương'})</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Thời gian:</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDate(selectedLeave.startDate)} — {formatDate(selectedLeave.endDate)} ({selectedLeave.totalDays} ngày)</strong>
              </div>
              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px', fontSize: '12px' }}>Lý do xin nghỉ:</span>
                <p style={{ margin: 0, color: 'var(--text-primary)' }}>{selectedLeave.reason}</p>
              </div>
            </div>

            {selectedLeave.status === 'pending' ? (
              <>
                <div style={{ marginBottom: '16px' }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Ý kiến phê duyệt / Ghi chú phản hồi
                  </label>
                  <textarea 
                    className="form-input" 
                    rows={2}
                    placeholder="Nhập căn cứ hoặc lời dặn dò cho nhân viên (tùy chọn)..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button 
                    type="button" 
                    className="btn btn-secondary"
                    onClick={() => setShowReviewModal(false)}
                    disabled={reviewSubmitting}
                    style={{ fontSize: '13px' }}
                  >
                    Đóng
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-danger"
                    onClick={() => setConfirmReviewDialog({ isOpen: true, action: 'rejected' })}
                    disabled={reviewSubmitting}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
                  >
                    <LuX size={14} />
                    <span>Từ chối</span>
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-primary"
                    onClick={() => setConfirmReviewDialog({ isOpen: true, action: 'approved' })}
                    disabled={reviewSubmitting}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
                  >
                    <LuCheck size={14} />
                    <span>Chấp thuận</span>
                  </button>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowReviewModal(false)} style={{ fontSize: '13px' }}>
                  Đóng
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 7. Confirmation Dialog for Employee Cancel */}
      <ConfirmationDialog
        isOpen={confirmCancelDialog.isOpen}
        onClose={() => setConfirmCancelDialog({ isOpen: false, leaveId: null })}
        onConfirm={handleConfirmCancel}
        title="Xác nhận hủy đơn xin nghỉ phép"
        message="Bạn có chắc chắn muốn hủy đơn nghỉ phép này không? Thao tác này sẽ hoàn trả ngày phép vào quỹ phép khả dụng."
        confirmText="Xác nhận hủy"
        confirmTone="danger"
      />

      {/* 8. Confirmation Dialog for Review Action */}
      <ConfirmationDialog
        isOpen={confirmReviewDialog.isOpen}
        onClose={() => setConfirmReviewDialog({ isOpen: false, action: null })}
        onConfirm={() => executeReviewAction(confirmReviewDialog.action)}
        title={confirmReviewDialog.action === 'approved' ? 'Xác nhận chấp thuận đơn nghỉ' : 'Xác nhận từ chối đơn nghỉ'}
        message={
          confirmReviewDialog.action === 'approved'
            ? 'Bạn có chắc chắn muốn phê duyệt đơn xin nghỉ này? Hệ thống sẽ ghi nhận lịch nghỉ và thông báo đến nhân viên.'
            : 'Bạn có chắc chắn muốn từ chối đơn xin nghỉ này?'
        }
        confirmText={confirmReviewDialog.action === 'approved' ? 'Duyệt đơn' : 'Từ chối đơn'}
        confirmTone={confirmReviewDialog.action === 'approved' ? 'primary' : 'danger'}
        loading={reviewSubmitting}
      />
    </div>
  );
};

export default LeaveManagement;
