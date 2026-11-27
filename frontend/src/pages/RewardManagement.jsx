import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  LuAward, 
  LuPlus, 
  LuSearch, 
  LuFilter, 
  LuCheck, 
  LuX, 
  LuClock, 
  LuCheckCheck, 
  LuFileText, 
  LuExternalLink, 
  LuSparkles,
  LuBuilding2,
  LuUser,
  LuDollarSign
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';

const REWARD_TYPES = [
  { value: 'KPI', label: 'Đạt / Vượt KPI cam kết', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.25)' },
  { value: 'Project', label: 'Hoàn thành dự án vượt tiến độ', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.25)' },
  { value: 'Monthly_Excellence', label: 'Nhân viên xuất sắc của tháng', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.25)' },
  { value: 'Special_Contribution', label: 'Cống hiến đặc biệt', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.12)', border: 'rgba(192, 132, 252, 0.25)' },
];

const RewardManagement = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isHR = (user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự'))) || user?.permissions?.includes('manage_hr');
  const isLineManager = user?.role === 'manager';

  const [proposals, setProposals] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDepartment, setFilterDepartment] = useState('ALL');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [reviewModal, setReviewModal] = useState({ isOpen: false, proposal: null, action: 'approve', note: '' });
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [form, setForm] = useState({
    recipientId: '',
    rewardType: 'KPI',
    amount: 1000000,
    reason: '',
    evidenceUrl: '',
  });

  useEffect(() => {
    fetchProposals();
    fetchEmployees();
    fetchDepartments();
  }, []);

  const fetchProposals = async () => {
    try {
      setLoading(true);
      const res = await api.get('/rewards');
      setProposals(res.data || []);
    } catch (err) {
      console.error('Lỗi khi tải danh sách khen thưởng:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await api.get('/employees', { params: { limit: 100 } });
      const empList = res.data.employees || [];
      // If line manager, filter down to their department only and exclude themselves
      if (isLineManager && !isHR) {
        const userDeptId = user.department?._id || user.department;
        setEmployees(empList.filter(e => {
          const empDeptId = e.department?._id || e.department;
          const empDeptName = e.department?.name || e.department;
          const notSelf = String(e._id) !== String(user?._id);
          const sameDept = String(empDeptId) === String(userDeptId) || (empDeptName && deptName && empDeptName === deptName);
          return notSelf && sameDept;
        }));
      } else {
        setEmployees(empList);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách nhân viên:', err);
    }
  };

  const fetchDepartments = async () => {
    try {
      const res = await api.get('/departments');
      setDepartments(res.data || []);
    } catch (err) {
      console.error('Lỗi khi tải danh sách phòng ban:', err);
    }
  };

  const handleCreateProposal = async (e) => {
    e.preventDefault();
    if (!form.recipientId) {
      alert('Vui lòng chọn nhân viên được đề xuất khen thưởng.');
      return;
    }
    if (!form.amount || Number(form.amount) <= 0) {
      alert('Số tiền thưởng phải lớn hơn 0 VNĐ.');
      return;
    }
    if (!form.reason.trim()) {
      alert('Vui lòng nhập lý do và thành tích khen thưởng.');
      return;
    }

    try {
      setSubmitting(true);
      await api.post('/rewards', form);
      setShowCreateModal(false);
      setForm({
        recipientId: '',
        rewardType: 'KPI',
        amount: 1000000,
        reason: '',
        evidenceUrl: '',
      });
      await fetchProposals();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi gửi đề xuất.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewProposal = async (e) => {
    e.preventDefault();
    if (!reviewModal.proposal) return;
    try {
      setSubmitting(true);
      const endpoint = reviewModal.action === 'approve'
        ? `/rewards/${reviewModal.proposal._id}/approve`
        : `/rewards/${reviewModal.proposal._id}/reject`;
      await api.post(endpoint, { reviewNote: reviewModal.note });
      setReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' });
      await fetchProposals();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi thẩm định đề xuất.');
    } finally {
      setSubmitting(false);
    }
  };

  // Metrics
  const metrics = useMemo(() => {
    const total = proposals.length;
    const pending = proposals.filter(p => p.status === 'pending').length;
    const approved = proposals.filter(p => p.status === 'approved').length;
    const rejected = proposals.filter(p => p.status === 'rejected').length;
    const totalBonus = proposals
      .filter(p => p.status === 'approved')
      .reduce((sum, p) => sum + (p.amount || 0), 0);
    return { total, pending, approved, rejected, totalBonus };
  }, [proposals]);

  // Filtered Proposals
  const filteredProposals = useMemo(() => {
    return proposals.filter(p => {
      const matchSearch = !searchTerm ||
        p.recipient?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.recipient?.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.reason?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchStatus = filterStatus === 'ALL' || p.status === filterStatus;
      
      const pDeptName = p.department?.name || p.department;
      const matchDept = filterDepartment === 'ALL' || pDeptName === filterDepartment;

      return matchSearch && matchStatus && matchDept;
    });
  }, [proposals, searchTerm, filterStatus, filterDepartment]);

  const columns = [
    {
      header: 'Nhân viên nhận thưởng',
      key: 'recipient',
      render: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
              fontSize: '13px'
            }}
          >
            {row.recipient?.name?.charAt(0)?.toUpperCase()}
          </div>
          <div>
            <strong style={{ color: 'var(--text-primary)', fontSize: '13px', display: 'block' }}>
              {row.recipient?.name || '—'}
            </strong>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {row.recipient?.employeeCode || 'NV'} • {row.department?.name || row.recipient?.department?.name || 'Phòng ban'}
            </span>
          </div>
        </div>
      )
    },
    {
      header: 'Loại thưởng & Số tiền',
      key: 'rewardInfo',
      render: (row) => {
        const typeConfig = REWARD_TYPES.find(t => t.value === row.rewardType) || {
          label: row.rewardType,
          color: '#60a5fa',
          bg: 'rgba(59, 130, 246, 0.12)',
          border: 'rgba(59, 130, 246, 0.25)'
        };
        return (
          <div>
            <span 
              style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '4px',
                background: typeConfig.bg,
                color: typeConfig.color,
                border: `1px solid ${typeConfig.border}`,
                display: 'inline-block'
              }}
            >
              {typeConfig.label}
            </span>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#4ade80', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {(row.amount || 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
        );
      }
    },
    {
      header: 'Lý do & Thành tích',
      key: 'reason',
      render: (row) => (
        <div style={{ maxWidth: '300px' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-primary)', lineHeight: 1.4, whiteSpace: 'normal' }}>
            {row.reason}
          </p>
          {row.evidenceUrl && (
            <a
              href={row.evidenceUrl}
              target="_blank"
              rel="noreferrer"
              style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '4px', 
                fontSize: '11px', 
                color: 'var(--brand-primary)', 
                marginTop: '4px', 
                textDecoration: 'underline' 
              }}
            >
              <LuExternalLink size={11} />
              <span>Xem tài liệu / minh chứng</span>
            </a>
          )}
        </div>
      )
    },
    {
      header: 'Người đề xuất & Ngày',
      key: 'proposer',
      render: (row) => (
        <div style={{ fontSize: '12px' }}>
          <strong style={{ color: 'var(--text-primary)', display: 'block' }}>
            {row.proposer?.name || 'Quản lý'}
          </strong>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {new Date(row.createdAt).toLocaleDateString('vi-VN')}
          </span>
        </div>
      )
    },
    {
      header: 'Trạng thái',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} size="sm" />
          {row.reviewNote && (
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.reviewNote}>
              Ghi chú: {row.reviewNote}
            </div>
          )}
        </div>
      )
    },
    ...(isHR ? [{
      header: 'Thao tác thẩm định',
      key: 'actions',
      render: (row) => {
        if (row.status !== 'pending') {
          return <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Đã kết luận</span>;
        }
        return (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setReviewModal({ isOpen: true, proposal: row, action: 'approve', note: '' })}
              title="Phê duyệt khen thưởng"
            >
              <LuCheck size={12} />
              <span>Duyệt</span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setReviewModal({ isOpen: true, proposal: row, action: 'reject', note: '' })}
              title="Từ chối đề xuất"
            >
              <LuX size={12} />
              <span>Từ chối</span>
            </button>
          </div>
        );
      }
    }] : [])
  ];

  const filterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input 
          type="text" 
          className="form-input" 
          placeholder="Tìm theo nhân viên, mã NV, thành tích..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
        />
      </div>

      <select 
        className="form-select" 
        value={filterStatus} 
        onChange={(e) => setFilterStatus(e.target.value)}
        style={{ width: 'auto', minWidth: '140px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="pending">Chờ phê duyệt</option>
        <option value="approved">Đã phê duyệt</option>
        <option value="rejected">Đã từ chối</option>
      </select>

      {isHR && (
        <select 
          className="form-select" 
          value={filterDepartment} 
          onChange={(e) => setFilterDepartment(e.target.value)}
          style={{ width: 'auto', minWidth: '140px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
        >
          <option value="ALL">Tất cả phòng ban</option>
          {departments.map(d => (
            <option key={d._id} value={d.name}>{d.name}</option>
          ))}
        </select>
      )}
    </div>
  );

  if (user?.role === 'admin') {
    return (
      <div className="page-container" style={{ padding: '40px 24px', textAlign: 'center', width: '100%' }}>
        <div style={{ maxWidth: '520px', margin: '60px auto 0', background: 'var(--bg-card, #111827)', padding: '36px 28px', borderRadius: '12px', border: '1px solid var(--border-color, #1e293b)', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <LuAward size={28} />
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary, #f8fafc)', marginBottom: '8px' }}>
            Quyền truy cập bị giới hạn
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6, marginBottom: '24px' }}>
            Chức năng <strong>Thi đua Khen thưởng & Thẩm định KPI</strong> thuộc thẩm quyền của <strong>Trưởng phòng ban</strong> và <strong>Trưởng phòng Nhân sự</strong>. Tài khoản Super Admin không trực tiếp quản lý đề xuất khen thưởng.
          </p>
          <button 
            type="button" 
            className="btn btn-primary"
            onClick={() => navigate('/')}
            style={{ fontSize: '13px', padding: '8px 18px' }}
          >
            Quay lại Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
          <div>
            <div className="saas-hero-badge">
              <LuAward size={12} />
              <span>Thi Đua Khen Thưởng & Ghi Nhận Thành Tích</span>
            </div>
            <h1 className="saas-hero-title">
              {isLineManager && !isHR 
                ? `Đề xuất Thưởng KPI & Thành tích — Phòng ${deptName || 'Bộ phận'}` 
                : 'Quản lý & Thẩm định Đề xuất Khen thưởng KPI'}
            </h1>
            <p className="saas-hero-subtitle">
              {isLineManager && !isHR
                ? 'Trưởng phòng khởi tạo phiếu đề xuất thưởng thành tích, KPI và hoàn thành dự án cho nhân sự dưới quyền.'
                : 'Rà soát định biên, thẩm định thành tích và phê duyệt các khoản thưởng KPI từ các Trưởng phòng.'}
            </p>
          </div>

          {(isLineManager || user?.role === 'admin') && (
            <button 
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
            >
              <LuPlus size={15} />
              <span>Tạo đề xuất khen thưởng</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Unified SaaS Metric Grid */}
      <div className="saas-metric-grid">
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">{isLineManager && !isHR ? 'Đề xuất của phòng' : 'Tổng số đề xuất'}</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
              <LuAward size={16} />
            </div>
          </div>
          <div className="saas-metric-value">
            {metrics.total} <span className="saas-metric-unit">phiếu</span>
          </div>
          <div className="saas-metric-sub">Hồ sơ đã tiếp nhận</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Đang chờ duyệt</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <LuClock size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: metrics.pending > 0 ? '#d97706' : undefined }}>
            {metrics.pending} <span className="saas-metric-unit">phiếu</span>
          </div>
          <div className="saas-metric-sub">{metrics.pending > 0 ? 'Cần thẩm định kịp thời' : 'Đã thẩm định hết'}</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Đã được phê duyệt</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <LuCheck size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#059669' }}>
            {metrics.approved} <span className="saas-metric-unit">phiếu</span>
          </div>
          <div className="saas-metric-sub">Đạt điều kiện chi trả</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Tổng tiền thưởng duyệt</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
              <LuDollarSign size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#2563eb' }}>
            {metrics.totalBonus.toLocaleString('vi-VN')} <span className="saas-metric-unit">đ</span>
          </div>
          <div className="saas-metric-sub">Tự động kết chuyển Payroll</div>
        </div>
      </div>

      {/* 3. SaaS Table Card */}
      <div className="saas-card">
        <div className="saas-card-header">
          <div>
            <h3 className="saas-card-title">Hồ Sơ Đề Xuất Khen Thưởng & Đãi Ngộ</h3>
            <p className="saas-card-subtitle">
              Theo dõi tiến độ xét duyệt thành tích, định biên khen thưởng và lưu trữ quyết định
            </p>
          </div>
        </div>
        <DataTable 
          columns={columns}
          data={filteredProposals}
          loading={loading}
          filters={filterToolbar}
          emptyTitle="Chưa có đề xuất khen thưởng nào"
          emptyDescription={isLineManager && !isHR 
            ? "Bạn có thể đề xuất thưởng KPI hoặc dự án cho nhân viên trong phòng ban bằng nút phía trên."
            : "Hiện tại không có đề xuất khen thưởng nào phù hợp với bộ lọc."}
        />
      </div>


      {/* 4. Modal: Create Reward Proposal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => !submitting && setShowCreateModal(false)}
        title="Lập Đề xuất Khen thưởng Nhân viên"
        maxWidth="540px"
      >
        <form onSubmit={handleCreateProposal}>
          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Nhân sự nhận khen thưởng <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <select
              className="form-select"
              value={form.recipientId}
              onChange={(e) => setForm(prev => ({ ...prev, recipientId: e.target.value }))}
              required
              style={{ fontSize: '12px' }}
            >
              <option value="">-- Chọn nhân viên {isLineManager && !isHR ? `thuộc Phòng ${deptName}` : ''} --</option>
              {employees.filter(e => e.isActive !== false).map(emp => (
                <option key={emp._id} value={emp._id}>
                  {emp.name} ({emp.employeeCode || 'NV'}) — {emp.position?.name || emp.position || 'Nhân viên'}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại khen thưởng *
              </label>
              <select
                className="form-select"
                value={form.rewardType}
                onChange={(e) => setForm(prev => ({ ...prev, rewardType: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                {REWARD_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số tiền thưởng đề xuất (VNĐ) *
              </label>
              <input
                className="form-input"
                type="number"
                min="10000"
                step="1000"
                value={form.amount}
                onChange={(e) => setForm(prev => ({ ...prev, amount: Number(e.target.value) }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          {/* Quick Amount Shortcuts */}
          <div style={{ display: 'flex', gap: '6px', marginBottom: '12px', flexWrap: 'wrap' }}>
            {[1000000, 2000000, 3000000, 5000000, 10000000].map(val => (
              <button
                key={val}
                type="button"
                style={{ 
                  fontSize: '11px', 
                  padding: '2px 8px', 
                  background: 'var(--bg-surface)', 
                  border: '1px solid var(--border-subtle)', 
                  borderRadius: '4px', 
                  color: 'var(--text-secondary)', 
                  cursor: 'pointer' 
                }}
                onClick={() => setForm(prev => ({ ...prev, amount: val }))}
              >
                + {val.toLocaleString('vi-VN')} đ
              </button>
            ))}
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Lý do & Thành tích cụ thể <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder="VD: Đạt 130% KPI tháng, hoàn thành module bảo mật vượt tiến độ 5 ngày..."
              value={form.reason}
              onChange={(e) => setForm(prev => ({ ...prev, reason: e.target.value }))}
              required
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Đường link minh chứng / Tài liệu đính kèm (nếu có)
            </label>
            <input
              className="form-input"
              type="url"
              placeholder="https://drive.google.com/... hoặc link tài liệu nghiệm thu"
              value={form.evidenceUrl}
              onChange={(e) => setForm(prev => ({ ...prev, evidenceUrl: e.target.value }))}
              style={{ fontSize: '12px' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowCreateModal(false)}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              {submitting ? 'Đang gửi...' : 'Gửi đề xuất khen thưởng'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Modal: Review Proposal (Approve / Reject) */}
      <Modal
        isOpen={reviewModal.isOpen}
        onClose={() => !submitting && setReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
        title={reviewModal.action === 'approve' ? 'Phê duyệt Khen thưởng' : 'Từ chối Đề xuất Khen thưởng'}
        maxWidth="460px"
      >
        <form onSubmit={handleReviewProposal}>
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Nhân sự: <strong>{reviewModal.proposal?.recipient?.name}</strong> ({reviewModal.proposal?.recipient?.employeeCode})
            </div>
            <div style={{ fontSize: '13px', color: '#4ade80', fontWeight: 700, marginBottom: '8px' }}>
              Số tiền thưởng: {reviewModal.proposal?.amount?.toLocaleString('vi-VN')} đ
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '8px 10px', borderRadius: '4px', margin: 0 }}>
              "{reviewModal.proposal?.reason}"
            </p>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {reviewModal.action === 'approve' ? 'Ý kiến phê duyệt (tùy chọn)' : 'Lý do từ chối *'}
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder={reviewModal.action === 'approve' ? 'Đã thẩm định và thông qua khoản thưởng...' : 'Nhập lý do không chấp thuận để Trưởng phòng nắm thông tin...'}
              value={reviewModal.note}
              onChange={(e) => setReviewModal(prev => ({ ...prev, note: e.target.value }))}
              required={reviewModal.action === 'reject'}
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className={reviewModal.action === 'approve' ? "btn btn-primary" : "btn btn-danger"}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              {submitting ? 'Đang lưu...' : (reviewModal.action === 'approve' ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default RewardManagement;
