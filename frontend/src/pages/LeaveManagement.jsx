import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import OvertimeManagement from './OvertimeManagement';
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
  LuLayers,
  LuFilePlus2,
  LuBuilding2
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

  // UC-14 & Unified Department Requests State
  const [activeMainTab, setActiveMainTab] = useState('leaves'); // 'leaves' | 'regularizations' | 'late_early' | 'overtime'
  const [regularizations, setRegularizations] = useState([]);
  const [loadingReg, setLoadingReg] = useState(false);
  const [regReviewModal, setRegReviewModal] = useState({ isOpen: false, reg: null, action: 'approve', note: '' });
  const [regReviewLoading, setRegReviewLoading] = useState(false);
  const [regSearchTerm, setRegSearchTerm] = useState('');
  const [regStatusFilter, setRegStatusFilter] = useState('ALL');
  const [regTypeFilter, setRegTypeFilter] = useState('ALL');

  // Late/Early Permission Filter States
  const [lateSearchTerm, setLateSearchTerm] = useState('');
  const [lateStatusFilter, setLateStatusFilter] = useState('ALL');

  // Overtime Tab Badge State
  const [otTabStats, setOtTabStats] = useState({ total: 0, pending: 0 });

  const location = useLocation();
  const navigate = useNavigate();

  const handleSwitchTab = (tabKey) => {
    setActiveMainTab(tabKey);
    navigate(`/leave?tab=${tabKey}`, { replace: true });
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    if (tab === 'regularizations') {
      setActiveMainTab('regularizations');
    } else if (tab === 'late_early' || tab === 'late-early') {
      setActiveMainTab('late_early');
    } else if (tab === 'overtime' || tab === 'ot') {
      setActiveMainTab('overtime');
    } else if (tab === 'leaves' || !tab) {
      setActiveMainTab('leaves');
    }
  }, [location.search]);

  useEffect(() => {
    fetchLeaves();
    fetchRegularizations();
    fetchOvertimeSummary();
  }, [user]);

  const fetchOvertimeSummary = async () => {
    if (!user) return;
    try {
      const endpoint =
        user.role === 'employee'
          ? '/overtime/my'
          : user.role === 'manager'
          ? '/overtime/department'
          : '/overtime';
      const res = await api.get(endpoint);
      const list = Array.isArray(res.data) ? res.data : [];
      setOtTabStats({
        total: list.length,
        pending: list.filter(o => o.status === 'pending').length
      });
    } catch (err) {
      console.error('Error fetching OT summary:', err);
    }
  };

  const fetchRegularizations = async () => {
    try {
      setLoadingReg(true);
      const endpoint = user.role === 'employee' ? '/regularizations/my' : '/regularizations';
      const res = await api.get(endpoint);
      setRegularizations(res.data || []);
    } catch (err) {
      console.error('Error fetching regularizations:', err);
    } finally {
      setLoadingReg(false);
    }
  };

  const handleProcessReg = async (e) => {
    e.preventDefault();
    if (!regReviewModal.reg) return;
    setRegReviewLoading(true);
    try {
      const endpoint = `/regularizations/${regReviewModal.reg._id}/${regReviewModal.action}`;
      await api.put(endpoint, { reviewNote: regReviewModal.note });
      setRegReviewModal({ isOpen: false, reg: null, action: 'approve', note: '' });
      await fetchRegularizations();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi xử lý đơn giải trình');
    } finally {
      setRegReviewLoading(false);
    }
  };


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
        rejectionReason: reviewComment,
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

  // Separate regular leaves vs Late/Early Permission requests
  const pureLeaves = useMemo(() => {
    return leaves.filter(item => item.leaveType !== 'Late/Early Permission');
  }, [leaves]);

  const lateEarlyLeaves = useMemo(() => {
    return leaves.filter(item => item.leaveType === 'Late/Early Permission');
  }, [leaves]);

  // Filtered leaves (Tab 1: Nghỉ phép)
  const filteredLeaves = useMemo(() => {
    return pureLeaves.filter((item) => {
      const matchSearch = 
        !searchTerm ||
        (item.user?.name && item.user.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.reason && item.reason.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.department && item.department.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchType = typeFilter === 'ALL' || item.leaveType === typeFilter;
      return matchSearch && matchStatus && matchType;
    });
  }, [pureLeaves, searchTerm, statusFilter, typeFilter]);

  // Filtered Regularizations (Tab 2: Giải trình chấm công)
  const filteredRegularizations = useMemo(() => {
    return regularizations.filter((item) => {
      const matchSearch =
        !regSearchTerm ||
        (item.user?.name && item.user.name.toLowerCase().includes(regSearchTerm.toLowerCase())) ||
        (item.reason && item.reason.toLowerCase().includes(regSearchTerm.toLowerCase()));
      const matchStatus = regStatusFilter === 'ALL' || item.status === regStatusFilter;
      const matchType = regTypeFilter === 'ALL' || item.reasonType === regTypeFilter;
      return matchSearch && matchStatus && matchType;
    });
  }, [regularizations, regSearchTerm, regStatusFilter, regTypeFilter]);

  // Filtered Late/Early Permissions (Tab 3: Đi trễ / về sớm)
  const filteredLateEarly = useMemo(() => {
    return lateEarlyLeaves.filter((item) => {
      const matchSearch =
        !lateSearchTerm ||
        (item.user?.name && item.user.name.toLowerCase().includes(lateSearchTerm.toLowerCase())) ||
        (item.reason && item.reason.toLowerCase().includes(lateSearchTerm.toLowerCase())) ||
        (item.department && item.department.toLowerCase().includes(lateSearchTerm.toLowerCase()));
      const matchStatus = lateStatusFilter === 'ALL' || item.status === lateStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [lateEarlyLeaves, lateSearchTerm, lateStatusFilter]);

  // Analytics
  const departmentData = useMemo(() => {
    if (!pureLeaves || pureLeaves.length === 0) return [];
    const counts = {};
    pureLeaves.forEach(l => {
      const dep = l.department || 'Chưa phân bổ';
      counts[dep] = (counts[dep] || 0) + 1;
    });
    return Object.keys(counts).map(key => ({ name: key, count: counts[key] }));
  }, [pureLeaves]);

  const leaveTypeData = useMemo(() => {
    if (!pureLeaves || pureLeaves.length === 0) return [];
    const counts = {};
    pureLeaves.forEach(l => {
      const type = formatLeaveTypeName(l.leaveType);
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.keys(counts).map(key => ({ name: key, value: counts[key] }));
  }, [pureLeaves]);

  const statusCounts = useMemo(() => {
    const total = pureLeaves.length;
    const pending = pureLeaves.filter(l => l.status === 'pending').length;
    const approved = pureLeaves.filter(l => l.status === 'approved').length;
    const rejected = pureLeaves.filter(l => l.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [pureLeaves]);

  const regStatusCounts = useMemo(() => {
    const total = regularizations.length;
    const pending = regularizations.filter(r => r.status === 'pending').length;
    const approved = regularizations.filter(r => r.status === 'approved').length;
    const rejected = regularizations.filter(r => r.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [regularizations]);

  const lateEarlyCounts = useMemo(() => {
    const total = lateEarlyLeaves.length;
    const pending = lateEarlyLeaves.filter(l => l.status === 'pending').length;
    const approved = lateEarlyLeaves.filter(l => l.status === 'approved').length;
    const rejected = lateEarlyLeaves.filter(l => l.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [lateEarlyLeaves]);

  const columns = [
    ...(user.role !== 'employee' ? [{
      header: 'Nhân sự & Phân cấp',
      key: 'employee',
      render: (row) => {
        const deptLabel = row.user?.department?.name || (typeof row.department === 'string' && !/^[0-9a-fA-F]{24}$/.test(row.department) ? row.department : 'Phòng ban');
        const isMgr = row.user?.role === 'manager' || row.isManagerRequest;
        const isVacant = row.isVacantDeptRequest;
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{row.user?.name || 'Nhân viên'}</strong>
              {isMgr ? (
                <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 7px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.16)', color: '#d97706', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                  Cấp Trưởng phòng
                </span>
              ) : isVacant ? (
                <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 7px', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                  Phòng khuyết TP
                </span>
              ) : null}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {row.user?.employeeCode ? `${row.user.employeeCode} • ` : ''}{deptLabel}
            </span>
          </div>
        );
      }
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
          {(row.rejectionReason || row.comment) && (
            <div style={{ fontSize: '11px', color: row.status === 'rejected' ? 'var(--status-danger-text)' : 'var(--brand-primary)', marginTop: '2px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }} title={row.rejectionReason || row.comment}>
              Phản hồi: {row.rejectionReason || row.comment}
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
      render: (row) => {
        const isOwnRequest = String(row.user?._id || row.user) === String(user._id);
        return (
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            {user.role !== 'employee' && row.status === 'pending' && !isOwnRequest && (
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

            {isOwnRequest && (row.status === 'pending' || (row.status === 'approved' && new Date(row.startDate) > new Date())) && (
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
        );
      }
    }
  ];

  // UC-14: Regularization Columns
  const regColumns = [
    {
      header: 'Ngày & Nhân sự',
      key: 'date',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
            {new Date(row.date).toLocaleDateString('vi-VN')}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {row.user?.name || 'Nhân viên'} {row.user?.employeeCode ? `• ${row.user.employeeCode}` : ''}
          </div>
        </div>
      )
    },
    {
      header: 'Loại giải trình',
      key: 'reasonType',
      render: (row) => {
        const typeMap = {
          forgot_checkin: 'Quên Check-in',
          forgot_checkout: 'Quên Check-out',
          device_error: 'Lỗi thiết bị / Camera',
          business_trip: 'Đi công tác'
        };
        return (
          <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)' }}>
            {typeMap[row.reasonType] || row.reasonType}
          </span>
        );
      }
    },
    {
      header: 'Giờ đề xuất bổ sung',
      key: 'proposedTime',
      render: (row) => (
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          <div>Vào: <span style={{ color: '#10B981', fontWeight: 600 }}>{row.proposedCheckIn ? new Date(row.proposedCheckIn).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'}</span></div>
          <div>Ra: <span style={{ color: '#10B981', fontWeight: 600 }}>{row.proposedCheckOut ? new Date(row.proposedCheckOut).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'}</span></div>
        </div>
      )
    },
    {
      header: 'Lý do & Minh chứng',
      key: 'reason',
      render: (row) => (
        <div style={{ maxWidth: '280px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-primary)', wordBreak: 'break-word' }}>
            {row.reason}
          </div>
          {row.evidenceUrl && (
            <a 
              href={row.evidenceUrl} 
              target="_blank" 
              rel="noreferrer" 
              style={{ fontSize: '11px', color: 'var(--brand-primary)', textDecoration: 'underline', marginTop: '2px', display: 'inline-block' }}
            >
              Xem minh chứng
            </a>
          )}
        </div>
      )
    },
    {
      header: 'Trạng thái',
      key: 'status',
      render: (row) => {
        const badgeMap = {
          pending: { status: 'pending', text: 'Chờ duyệt' },
          approved: { status: 'approved', text: 'Đã duyệt' },
          rejected: { status: 'rejected', text: 'Từ chối' },
        };
        const b = badgeMap[row.status] || { status: 'neutral', text: row.status };
        return (
          <div>
            <StatusBadge status={b.status} text={b.text} size="sm" />
            {row.reviewNote && (
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Ghi chú: {row.reviewNote}
              </div>
            )}
          </div>
        );
      }
    },
    ...(user.role === 'admin' || user.role === 'manager' ? [{
      header: 'Thao tác',
      key: 'actions',
      render: (row) => {
        if (row.status !== 'pending') return <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Đã xử lý</span>;
        return (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '3px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setRegReviewModal({ isOpen: true, reg: row, action: 'approve', note: '' })}
            >
              <LuCheck size={12} />
              <span>Duyệt</span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ padding: '3px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setRegReviewModal({ isOpen: true, reg: row, action: 'reject', note: '' })}
            >
              <LuX size={12} />
              <span>Từ chối</span>
            </button>
          </div>
        );
      }
    }] : [])
  ];

  // Integrated Filter Toolbar (Tab 1: Nghỉ phép)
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
        <option value="Unpaid Leave">Không lương</option>
        <option value="Other">Khác</option>
      </select>
    </div>
  );

  // Integrated Filter Toolbar (Tab 2: Giải trình chấm công)
  const regFilterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input
          type="text"
          className="form-input"
          placeholder="Tìm kiếm nhân viên, lý do giải trình..."
          value={regSearchTerm}
          onChange={(e) => setRegSearchTerm(e.target.value)}
          style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
        />
      </div>

      <select
        className="form-select"
        value={regStatusFilter}
        onChange={(e) => setRegStatusFilter(e.target.value)}
        style={{ width: 'auto', minWidth: '130px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="pending">Đang chờ duyệt</option>
        <option value="approved">Đã duyệt</option>
        <option value="rejected">Từ chối</option>
      </select>

      <select
        className="form-select"
        value={regTypeFilter}
        onChange={(e) => setRegTypeFilter(e.target.value)}
        style={{ width: 'auto', minWidth: '150px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả loại giải trình</option>
        <option value="forgot_checkin">Quên Check-in</option>
        <option value="forgot_checkout">Quên Check-out</option>
        <option value="device_error">Lỗi thiết bị / Camera</option>
        <option value="business_trip">Đi công tác</option>
      </select>
    </div>
  );

  // Integrated Filter Toolbar (Tab 3: Đi trễ / về sớm)
  const lateEarlyFilterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input
          type="text"
          className="form-input"
          placeholder="Tìm kiếm nhân viên, lý do đi trễ/về sớm..."
          value={lateSearchTerm}
          onChange={(e) => setLateSearchTerm(e.target.value)}
          style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
        />
      </div>

      <select
        className="form-select"
        value={lateStatusFilter}
        onChange={(e) => setLateStatusFilter(e.target.value)}
        style={{ width: 'auto', minWidth: '130px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="pending">Đang chờ duyệt</option>
        <option value="approved">Đã duyệt</option>
        <option value="rejected">Từ chối</option>
        <option value="cancelled">Đã hủy</option>
      </select>
    </div>
  );

  const actionButtons = (user.role === 'employee' || user.role === 'manager') ? (
    <button 
      type="button"
      className="btn btn-primary"
      onClick={() => setShowCreateModal(true)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
    >
      <LuPlus size={14} />
      <span>{user.role === 'manager' ? 'Tạo đơn cá nhân (Trình BGD)' : 'Tạo đơn nghỉ phép'}</span>
    </button>
  ) : null;

  if (loading && leaves.length === 0) {
    return <LoadingState message="Đang tải dữ liệu nghỉ phép..." />;
  }

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div className="saas-hero-badge">
              <LuCalendar size={13} />
              <span>Quản lý Đơn từ & Phê duyệt Phân cấp</span>
            </div>
            <h1 className="saas-hero-title">
              {user.role === 'admin' 
                ? 'Tổng quan Đơn từ Toàn công ty & Phê duyệt Cấp Quản lý' 
                : user.role === 'manager' 
                  ? `Duyệt đơn phòng ban — ${user?.department?.name || 'Phòng ban'}` 
                  : 'Đơn xin nghỉ & Chuyên cần của tôi'}
            </h1>
            <p className="saas-hero-subtitle">
              {user.role === 'employee' 
                ? 'Theo dõi quỹ ngày phép năm, nộp đơn xin nghỉ, đi trễ/về sớm, giải trình chấm công và đăng ký OT trực tuyến.' 
                : 'Thẩm định, kiểm soát và phê duyệt các đơn nghỉ phép, giải trình chấm công, xin đi trễ/về sớm và làm thêm giờ (OT).'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {(user.role === 'employee' || user.role === 'manager') && (
              <button 
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFormData(prev => ({
                    ...prev,
                    leaveType: activeMainTab === 'late_early' ? 'Late/Early Permission' : 'Annual Leave'
                  }));
                  setShowCreateModal(true);
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: 600, boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)' }}
              >
                <LuPlus size={15} />
                <span>
                  {user.role === 'manager'
                    ? 'Tạo đơn của Trưởng phòng (Trình BGD)'
                    : activeMainTab === 'late_early'
                    ? 'Tạo đơn đi trễ / về sớm'
                    : 'Tạo đơn xin nghỉ'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '8px', color: 'var(--status-danger-text)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
          <LuShieldAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 2. SaaS 4-Tab Pill Bar: Nghỉ phép | Giải trình chấm công | Đi trễ / về sớm | Làm thêm giờ (OT) */}
      <div className="saas-pill-tabs" style={{ marginBottom: '20px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => handleSwitchTab('leaves')}
          className={`saas-pill-tab ${activeMainTab === 'leaves' ? 'active' : ''}`}
        >
          <LuCalendar size={14} />
          <span>Nghỉ phép</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeMainTab === 'leaves' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeMainTab === 'leaves' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {pureLeaves.length}
          </span>
          {statusCounts.pending > 0 && (
            <span style={{ background: '#f59e0b', color: '#000', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '10px', marginLeft: '4px' }}>
              {statusCounts.pending} chờ duyệt
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('regularizations')}
          className={`saas-pill-tab ${activeMainTab === 'regularizations' ? 'active' : ''}`}
        >
          <LuFilePlus2 size={14} />
          <span>Giải trình chấm công</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeMainTab === 'regularizations' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeMainTab === 'regularizations' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {regularizations.length}
          </span>
          {regStatusCounts.pending > 0 && (
            <span style={{ background: '#f59e0b', color: '#000', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '10px', marginLeft: '4px' }}>
              {regStatusCounts.pending} chờ duyệt
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('late_early')}
          className={`saas-pill-tab ${activeMainTab === 'late_early' ? 'active' : ''}`}
        >
          <LuClock size={14} />
          <span>Đi trễ / về sớm</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeMainTab === 'late_early' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeMainTab === 'late_early' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {lateEarlyLeaves.length}
          </span>
          {lateEarlyCounts.pending > 0 && (
            <span style={{ background: '#f59e0b', color: '#000', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '10px', marginLeft: '4px' }}>
              {lateEarlyCounts.pending} chờ duyệt
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab('overtime')}
          className={`saas-pill-tab ${activeMainTab === 'overtime' ? 'active' : ''}`}
        >
          <LuLayers size={14} />
          <span>Làm thêm giờ (OT)</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeMainTab === 'overtime' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeMainTab === 'overtime' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {otTabStats.total}
          </span>
          {otTabStats.pending > 0 && (
            <span style={{ background: '#f59e0b', color: '#000', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '10px', marginLeft: '4px' }}>
              {otTabStats.pending} chờ duyệt
            </span>
          )}
        </button>
      </div>

      {activeMainTab === 'leaves' && (
        <>
          {/* 3. Operational SaaS Metric Grid */}
          <div className="saas-metric-grid">
            {user.role === 'employee' ? (
              <>
                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Quỹ phép năm</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                      <LuCalendar size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value">{stats.total || 15} <span className="saas-metric-unit">ngày</span></div>
                  <div className="saas-metric-sub">Hạn mức theo hợp đồng</div>
                </div>

                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Phép đã dùng</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                      <LuClock size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value" style={{ color: '#d97706' }}>{stats.used || 0} <span className="saas-metric-unit">ngày</span></div>
                  <div className="saas-metric-sub">Đã được phê duyệt</div>
                </div>

                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Phép khả dụng</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                      <LuShieldCheck size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value" style={{ color: '#059669' }}>{stats.remaining || 0} <span className="saas-metric-unit">ngày</span></div>
                  <div className="saas-metric-sub">Số ngày có thể nghỉ</div>
                </div>

                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Đang chờ duyệt</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
                      <LuFileText size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value" style={{ color: '#2563eb' }}>{stats.pending || 0} <span className="saas-metric-unit">đơn</span></div>
                  <div className="saas-metric-sub">Quản lý đang xem xét</div>
                </div>
              </>
            ) : (
              <>
                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Tổng số đơn nghỉ</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                      <LuFileText size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value">{statusCounts.total}</div>
                  <div className="saas-metric-sub">Toàn bộ hồ sơ phát sinh</div>
                </div>

                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Chờ phê duyệt</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                      <LuClock size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value" style={{ color: statusCounts.pending > 0 ? '#d97706' : undefined }}>
                    {statusCounts.pending}
                  </div>
                  <div className="saas-metric-sub">
                    {statusCounts.pending > 0 ? 'Cần xử lý kịp thời' : 'Đã thẩm định hết'}
                  </div>
                </div>

                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Đã chấp thuận</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                      <LuCheck size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value" style={{ color: '#059669' }}>
                    {statusCounts.approved}
                  </div>
                  <div className="saas-metric-sub">Hợp lệ & đồng bộ công</div>
                </div>

                <div className="saas-metric-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="saas-metric-label">Đã từ chối</span>
                    <div className="saas-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                      <LuX size={18} />
                    </div>
                  </div>
                  <div className="saas-metric-value" style={{ color: '#dc2626' }}>
                    {statusCounts.rejected}
                  </div>
                  <div className="saas-metric-sub">Không đủ điều kiện</div>
                </div>
              </>
            )}
          </div>

          {/* 4. Analytics for Manager / Admin */}
          {user.role !== 'employee' && departmentData.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '24px' }}>
              <div className="saas-card" style={{ padding: '20px' }}>
                <div className="saas-card-header" style={{ marginBottom: '16px' }}>
                  <div className="saas-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <LuBuilding2 size={16} style={{ color: '#4f46e5' }} />
                    <span>Phân bổ đơn theo phòng ban</span>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Khối phát sinh nhiều nhất</span>
                </div>
                <div style={{ width: '100%', height: '220px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={departmentData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" fontSize={11} stroke="#64748b" tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} fontSize={11} stroke="#64748b" tickLine={false} axisLine={false} />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'var(--bg-card)', 
                          borderColor: 'var(--border-color)', 
                          borderRadius: 8, 
                          fontSize: '12px',
                          boxShadow: 'var(--shadow-md)',
                          color: 'var(--text-primary)'
                        }} 
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={36}>
                        {departmentData.map((entry, index) => (
                          <Cell key={`dept-cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="saas-card" style={{ padding: '20px' }}>
                <div className="saas-card-header" style={{ marginBottom: '16px' }}>
                  <div className="saas-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <LuLayers size={16} style={{ color: '#06b6d4' }} />
                    <span>Cơ cấu loại nghỉ phép</span>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Tỷ trọng danh mục nghỉ</span>
                </div>
                <div style={{ width: '100%', height: '220px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={leaveTypeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} innerRadius={42} label paddingAngle={2}>
                        {leaveTypeData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'var(--bg-card)', 
                          borderColor: 'var(--border-color)', 
                          borderRadius: 8, 
                          fontSize: '12px',
                          boxShadow: 'var(--shadow-md)',
                          color: 'var(--text-primary)'
                        }} 
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* 5. Dense Data Table in SaaS Card */}
          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="saas-card-title">Hồ Sơ Đơn Xin Nghỉ Phép</h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Hiển thị {filteredLeaves.length} bản ghi phù hợp với tiêu chí lọc
                </p>
              </div>
            </div>
            <DataTable 
              columns={columns}
              data={filteredLeaves}
              loading={loading}
              filters={filterToolbar}
              actions={actionButtons}
              emptyTitle="Không có dữ liệu đơn nghỉ phép"
              emptyDescription="Không có bản ghi đơn nghỉ phép nào phù hợp với bộ lọc hiện tại."
            />
          </div>
        </>
      )}

      {/* TAB 2: Giải trình chấm công (UC-14) */}
      {activeMainTab === 'regularizations' && (
        <>
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Tổng đơn giải trình</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuFilePlus2 size={18} />
                </div>
              </div>
              <div className="saas-metric-value">{regStatusCounts.total}</div>
              <div className="saas-metric-sub">Quên chấm công / Công tác</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Chờ phê duyệt</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                  <LuClock size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: regStatusCounts.pending > 0 ? '#d97706' : undefined }}>
                {regStatusCounts.pending}
              </div>
              <div className="saas-metric-sub">
                {regStatusCounts.pending > 0 ? 'Cần thẩm định minh chứng' : 'Đã xử lý hết'}
              </div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Đã chấp thuận</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                  <LuCheck size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#059669' }}>
                {regStatusCounts.approved}
              </div>
              <div className="saas-metric-sub">Đã đồng bộ bản ghi công</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Đã từ chối</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                  <LuX size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#dc2626' }}>
                {regStatusCounts.rejected}
              </div>
              <div className="saas-metric-sub">Không đủ căn cứ xác thực</div>
            </div>
          </div>

          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="saas-card-title">Danh Sách Đơn Giải Trình Chấm Công</h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Các trường hợp quên chấm công, lỗi thiết bị hoặc đi công tác ngoại kiểm ({filteredRegularizations.length} bản ghi)
                </p>
              </div>
            </div>
            <DataTable 
              columns={regColumns}
              data={filteredRegularizations}
              loading={loadingReg}
              filters={regFilterToolbar}
              emptyTitle="Chưa có đơn giải trình chấm công nào"
              emptyDescription="Các đơn giải trình khi quên check-in/out, lỗi thiết bị hoặc đi công tác sẽ hiển thị tại đây."
            />
          </div>
        </>
      )}

      {/* TAB 3: Đi trễ / về sớm */}
      {activeMainTab === 'late_early' && (
        <>
          <div className="saas-metric-grid">
            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Tổng đơn đi trễ / về sớm</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                  <LuClock size={18} />
                </div>
              </div>
              <div className="saas-metric-value">{lateEarlyCounts.total}</div>
              <div className="saas-metric-sub">Xin phép đi muộn / về sớm</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Chờ phê duyệt</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                  <LuClock size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: lateEarlyCounts.pending > 0 ? '#d97706' : undefined }}>
                {lateEarlyCounts.pending}
              </div>
              <div className="saas-metric-sub">
                {lateEarlyCounts.pending > 0 ? 'Cần xét duyệt kịp thời' : 'Đã xét duyệt hết'}
              </div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Đã chấp thuận</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                  <LuCheck size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#059669' }}>
                {lateEarlyCounts.approved}
              </div>
              <div className="saas-metric-sub">Miễn trừ lỗi chuyên cần</div>
            </div>

            <div className="saas-metric-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="saas-metric-label">Đã từ chối</span>
                <div className="saas-metric-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                  <LuX size={18} />
                </div>
              </div>
              <div className="saas-metric-value" style={{ color: '#dc2626' }}>
                {lateEarlyCounts.rejected}
              </div>
              <div className="saas-metric-sub">Không đủ điều kiện miễn trừ</div>
            </div>
          </div>

          <div className="saas-card" style={{ padding: '20px' }}>
            <div className="saas-card-header" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="saas-card-title">Danh Sách Đơn Xin Đi Trễ / Về Sớm</h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Đơn xin phép đi trễ hoặc về sớm có lý do chính đáng, không trừ vào quỹ phép năm ({filteredLateEarly.length} bản ghi)
                </p>
              </div>
            </div>
            <DataTable
              columns={columns}
              data={filteredLateEarly}
              loading={loading}
              filters={lateEarlyFilterToolbar}
              actions={
                user.role === 'employee' ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setFormData(prev => ({ ...prev, leaveType: 'Late/Early Permission' }));
                      setShowCreateModal(true);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
                  >
                    <LuPlus size={14} />
                    <span>Tạo đơn đi trễ / về sớm</span>
                  </button>
                ) : null
              }
              emptyTitle="Chưa có đơn xin đi trễ / về sớm nào"
              emptyDescription="Các đơn xin phép đi trễ hoặc về sớm trong phòng ban sẽ hiển thị tại đây."
            />
          </div>
        </>
      )}

      {/* TAB 4: Làm thêm giờ (OT) */}
      {activeMainTab === 'overtime' && (
        <OvertimeManagement
          embedded={true}
          onStatsChange={setOtTabStats}
        />
      )}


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
              {(selectedLeave.rejectionReason || selectedLeave.comment) && (
                <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px', fontSize: '12px' }}>Phản hồi phê duyệt:</span>
                  <p style={{ margin: 0, color: selectedLeave.status === 'rejected' ? 'var(--status-danger-text)' : 'var(--brand-primary)', fontWeight: 500 }}>
                    {selectedLeave.rejectionReason || selectedLeave.comment}
                  </p>
                </div>
              )}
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

      {/* 9. Modal for Regularization Review (UC-14) */}
      <Modal
        isOpen={regReviewModal.isOpen}
        onClose={() => setRegReviewModal({ isOpen: false, reg: null, action: 'approve', note: '' })}
        title={regReviewModal.action === 'approve' ? 'Phê duyệt đơn giải trình chấm công' : 'Từ chối đơn giải trình chấm công'}
        subtitle={`Nhân viên: ${regReviewModal.reg?.user?.name || ''}`}
        icon={regReviewModal.action === 'approve' ? LuCheck : LuX}
        maxWidth="460px"
      >
        <form onSubmit={handleProcessReg}>
          <div style={{ marginBottom: '14px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            <div>Ngày giải trình: <strong style={{ color: 'var(--text-primary)' }}>{regReviewModal.reg ? new Date(regReviewModal.reg.date).toLocaleDateString('vi-VN') : ''}</strong></div>
            <div style={{ marginTop: '4px' }}>Lý do: <em>{regReviewModal.reg?.reason}</em></div>
            {regReviewModal.action === 'approve' && (
              <div style={{ marginTop: '8px', padding: '8px 10px', background: 'rgba(16,185,129,0.1)', color: '#10B981', borderRadius: '6px', fontSize: '12px' }}>
                Khi phê duyệt, hệ thống sẽ tự động cập nhật hoặc tạo bản ghi chấm công thực tế cho ngày này.
              </div>
            )}
          </div>
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '12px', marginBottom: '6px', display: 'block', color: 'var(--text-secondary)' }}>
              {regReviewModal.action === 'reject' ? 'Lý do từ chối *' : 'Ghi chú thẩm định'}
            </label>
            <textarea
              className="form-input"
              rows={2}
              required={regReviewModal.action === 'reject'}
              placeholder="Nhập phản hồi cho nhân viên..."
              value={regReviewModal.note}
              onChange={(e) => setRegReviewModal(prev => ({ ...prev, note: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRegReviewModal({ isOpen: false, reg: null, action: 'approve', note: '' })}
              disabled={regReviewLoading}
            >
              Hủy
            </button>
            <button
              type="submit"
              className={`btn ${regReviewModal.action === 'approve' ? 'btn-primary' : 'btn-danger'}`}
              disabled={regReviewLoading}
            >
              {regReviewLoading ? 'Đang xử lý...' : (regReviewModal.action === 'approve' ? 'Xác nhận duyệt' : 'Xác nhận từ chối')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default LeaveManagement;
