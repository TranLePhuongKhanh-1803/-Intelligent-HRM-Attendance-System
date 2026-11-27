import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  LuUserPlus, 
  LuPlus, 
  LuSearch, 
  LuFilter, 
  LuCheck, 
  LuX, 
  LuClock, 
  LuCheckCheck, 
  LuBuilding2, 
  LuDollarSign, 
  LuCalendar, 
  LuSparkles,
  LuFileText,
  LuUsers,
  LuUserCheck,
  LuTriangleAlert
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';

const REASONS = [
  { value: 'Expansion', label: 'Mở rộng quy mô', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.25)' },
  { value: 'Replacement', label: 'Thay thế nhân sự nghỉ việc', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.25)' },
  { value: 'New_Project', label: 'Phục vụ dự án công nghệ mới', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.25)' },
];

const RecruitmentManagement = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isHR = (user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự'))) || user?.permissions?.includes('manage_hr');
  const isLineManager = user?.role === 'manager';

  const [proposals, setProposals] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDepartment, setFilterDepartment] = useState('ALL');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [reviewModal, setReviewModal] = useState({ isOpen: false, proposal: null, action: 'approve', note: '' });
  const [onboardingModal, setOnboardingModal] = useState({ isOpen: false, proposal: null });
  const [submitting, setSubmitting] = useState(false);

  // Form State: Create Requisition
  const [form, setForm] = useState({
    positionTitle: '',
    department: '',
    quantity: 1,
    expectedSalary: 15000000,
    reason: 'Expansion',
    requirements: '',
    expectedStartDate: '',
  });

  // Form State: Onboarding
  const [onboardingForm, setOnboardingForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: 'defaultPassword123',
    department: '',
    position: '',
    contractType: 'Probation',
    basicSalary: 10000000,
    contractStartDate: new Date().toISOString().substring(0, 10),
  });

  useEffect(() => {
    if (isHR || isLineManager) {
      fetchProposals();
      fetchDepartments();
    }
  }, [isHR, isLineManager]);

  const fetchProposals = async () => {
    try {
      setLoading(true);
      const res = await api.get('/recruitments');
      setProposals(res.data || []);
    } catch (err) {
      console.error('Lỗi khi tải đề xuất tuyển dụng:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      const res = await api.get('/departments');
      const depts = res.data || [];
      setDepartments(depts);
      if (depts.length > 0 && !form.department) {
        // If line manager, preselect their department
        const myDept = depts.find(d => d.name === deptName || d._id === (user.department?._id || user.department));
        setForm(prev => ({ ...prev, department: myDept?._id || depts[0]._id }));
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách phòng ban:', err);
    }
  };

  // UC-26: Submit Recruitment Requisition
  const handleCreateProposal = async (e) => {
    e.preventDefault();
    if (!form.positionTitle.trim()) {
      alert('Vui lòng nhập vị trí/chức danh cần tuyển dụng.');
      return;
    }
    if (!form.quantity || Number(form.quantity) <= 0) {
      alert('Số lượng nhân sự cần tuyển phải lớn hơn 0.');
      return;
    }

    try {
      setSubmitting(true);
      await api.post('/recruitments', form);
      setShowCreateModal(false);
      setForm({
        positionTitle: '',
        department: departments[0]?._id || '',
        quantity: 1,
        expectedSalary: 15000000,
        reason: 'Expansion',
        requirements: '',
        expectedStartDate: '',
      });
      await fetchProposals();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi gửi đề xuất tuyển dụng.');
    } finally {
      setSubmitting(false);
    }
  };

  // UC-27: Approve / Reject Requisition
  const handleReviewProposal = async (e) => {
    e.preventDefault();
    if (!reviewModal.proposal) return;
    try {
      setSubmitting(true);
      const endpoint = reviewModal.action === 'approve'
        ? `/recruitments/${reviewModal.proposal._id}/approve`
        : `/recruitments/${reviewModal.proposal._id}/reject`;
      await api.post(endpoint, { reviewNote: reviewModal.note });
      setReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' });
      await fetchProposals();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi thẩm định đề xuất tuyển dụng.');
    } finally {
      setSubmitting(false);
    }
  };

  // UC-28: Open Onboarding Modal
  const handleOpenOnboarding = (proposal) => {
    setOnboardingModal({ isOpen: true, proposal });
    setOnboardingForm({
      name: '',
      email: '',
      phone: '',
      password: 'defaultPassword123',
      department: proposal.department?.name || 'IT',
      position: proposal.positionTitle || 'Nhân viên',
      contractType: 'Probation',
      basicSalary: proposal.expectedSalary || 10000000,
      contractStartDate: proposal.expectedStartDate 
        ? new Date(proposal.expectedStartDate).toISOString().substring(0, 10) 
        : new Date().toISOString().substring(0, 10),
    });
  };

  // UC-28: Submit Onboarding New Employee
  const handleSubmitOnboarding = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await api.post('/employees', {
        ...onboardingForm,
        role: 'employee',
      });
      setOnboardingModal({ isOpen: false, proposal: null });
      alert('Tiếp nhận nhân sự mới (Onboarding) thành công! Hệ thống đã tự động tạo tài khoản và HĐLĐ thử việc.');
      await fetchProposals();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi tiếp nhận ứng viên mới');
    } finally {
      setSubmitting(false);
    }
  };

  // Metrics
  const metrics = useMemo(() => {
    const total = proposals.length;
    const pending = proposals.filter(p => p.status === 'pending').length;
    const approved = proposals.filter(p => p.status === 'approved').length;
    const totalHeads = proposals
      .filter(p => p.status === 'approved' || p.status === 'pending')
      .reduce((sum, p) => sum + (p.quantity || 0), 0);
    return { total, pending, approved, totalHeads };
  }, [proposals]);

  // Filtered Proposals
  const filteredProposals = useMemo(() => {
    return proposals.filter(p => {
      const matchSearch = !searchTerm ||
        p.positionTitle?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.department?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.requirements?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchStatus = filterStatus === 'ALL' || p.status === filterStatus;
      
      const pDeptName = p.department?.name || p.department;
      const matchDept = filterDepartment === 'ALL' || pDeptName === filterDepartment;

      return matchSearch && matchStatus && matchDept;
    });
  }, [proposals, searchTerm, filterStatus, filterDepartment]);

  const columns = [
    {
      header: 'Vị trí & Phòng ban',
      key: 'position',
      render: (row) => (
        <div>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px', display: 'block' }}>
            {row.positionTitle}
          </strong>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {row.department?.name || 'Phòng ban'}
          </span>
        </div>
      )
    },
    {
      header: 'Định biên & Mức lương',
      key: 'quantity_salary',
      render: (row) => (
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Số lượng: <span style={{ color: 'var(--brand-primary)', fontWeight: 700 }}>{row.quantity}</span> nhân sự
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', marginTop: '2px' }}>
            Dự kiến: {row.expectedSalary ? `${row.expectedSalary.toLocaleString('vi-VN')} đ` : 'Thỏa thuận'}
          </div>
        </div>
      )
    },
    {
      header: 'Lý do tuyển dụng',
      key: 'reason',
      render: (row) => {
        const reasonConfig = REASONS.find(r => r.value === row.reason) || {
          label: row.reason,
          color: '#94a3b8',
          bg: 'rgba(148, 163, 184, 0.12)',
          border: 'rgba(148, 163, 184, 0.25)'
        };
        return (
          <span 
            style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: reasonConfig.bg,
              color: reasonConfig.color,
              border: `1px solid ${reasonConfig.border}`
            }}
          >
            {reasonConfig.label}
          </span>
        );
      }
    },
    {
      header: 'Yêu cầu & Ngày đi làm',
      key: 'requirements',
      render: (row) => (
        <div style={{ maxWidth: '240px' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.requirements}>
            {row.requirements || 'Theo mô tả chuẩn vị trí'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Bắt đầu: {row.expectedStartDate ? new Date(row.expectedStartDate).toLocaleDateString('vi-VN') : 'Càng sớm càng tốt'}
          </div>
        </div>
      )
    },
    {
      header: 'Người lập & Ngày',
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
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => {
        return (
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            {/* UC-27: Approve / Reject for HR Manager / Admin */}
            {isHR && row.status === 'pending' && (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  onClick={() => setReviewModal({ isOpen: true, proposal: row, action: 'approve', note: '' })}
                  title="Phê duyệt đề xuất tuyển dụng"
                >
                  <LuCheck size={12} />
                  <span>Duyệt</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  onClick={() => setReviewModal({ isOpen: true, proposal: row, action: 'reject', note: '' })}
                  title="Từ chối đề xuất tuyển dụng"
                >
                  <LuX size={12} />
                  <span>Từ chối</span>
                </button>
              </>
            )}

            {/* UC-28: Onboarding button for HR when approved */}
            {isHR && row.status === 'approved' && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ 
                  padding: '3px 8px', 
                  fontSize: '11px', 
                  height: '26px', 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '4px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: '#4ade80',
                  borderColor: 'rgba(16, 185, 129, 0.3)'
                }}
                onClick={() => handleOpenOnboarding(row)}
                title="Tiếp nhận ứng viên trúng tuyển vào hệ thống"
              >
                <LuUserCheck size={12} />
                <span>Onboarding</span>
              </button>
            )}

            {row.status !== 'pending' && !isHR && (
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Đã xử lý</span>
            )}
          </div>
        );
      }
    }
  ];

  const filterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input 
          type="text" 
          className="form-input" 
          placeholder="Tìm theo vị trí, phòng ban, yêu cầu..." 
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

  // Permission Guard: Only HR Manager, Admin & Department Heads (Line Managers)
  if (!isHR && !isLineManager) {
    return (
      <div className="page-container" style={{ padding: '40px 24px', textAlign: 'center', width: '100%' }}>
        <div style={{ maxWidth: '520px', margin: '60px auto 0', background: 'var(--bg-surface)', padding: '36px 28px', borderRadius: '12px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <LuTriangleAlert size={28} />
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Quyền truy cập bị giới hạn
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '24px' }}>
            Chức năng này chỉ dành riêng cho <strong>Trưởng phòng Bộ phận</strong> để lập đề xuất tuyển dụng và <strong>Trưởng phòng Nhân sự (HR Manager)</strong> để thẩm định, phê duyệt và tiếp nhận nhân sự.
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
              <LuUserPlus size={12} />
              <span>Quy Trình Tuyển Dụng & Onboarding Nhân Sự</span>
            </div>
            <h1 className="saas-hero-title">
              {isHR ? 'Quản trị Tuyển dụng & Quy trình Onboarding' : 'Lập & Theo dõi Đề xuất Tuyển dụng'}
            </h1>
            <p className="saas-hero-subtitle">
              {isHR 
                ? 'Thẩm định định biên nhân sự, phê duyệt đề xuất tuyển dụng từ các Trưởng phòng và tiếp nhận nhân sự mới (Onboarding).'
                : 'Trưởng phòng lập phiếu đề xuất bổ sung nhân sự cho bộ phận và gửi đến Trưởng phòng Nhân sự (HR Manager) phê duyệt.'}
            </p>
          </div>

          <button 
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
          >
            <LuPlus size={15} />
            <span>Lập đề xuất tuyển dụng</span>
          </button>
        </div>
      </div>

      {/* 2. Unified SaaS Metric Grid */}
      <div className="saas-metric-grid">
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Tổng số phiếu đề xuất</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
              <LuFileText size={16} />
            </div>
          </div>
          <div className="saas-metric-value">
            {metrics.total} <span className="saas-metric-unit">phiếu</span>
          </div>
          <div className="saas-metric-sub">Hồ sơ đã ghi nhận</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Chờ thẩm định</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <LuClock size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: metrics.pending > 0 ? '#d97706' : undefined }}>
            {metrics.pending} <span className="saas-metric-unit">phiếu</span>
          </div>
          <div className="saas-metric-sub">{metrics.pending > 0 ? 'Cần HR xem xét' : 'Đã thẩm định hết'}</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Kế hoạch đã thông qua</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <LuCheckCheck size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#059669' }}>
            {metrics.approved} <span className="saas-metric-unit">kế hoạch</span>
          </div>
          <div className="saas-metric-sub">Sẵn sàng tuyển mộ</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Tổng định biên cần tuyển</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
              <LuUserPlus size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#2563eb' }}>
            {metrics.totalHeads} <span className="saas-metric-unit">nhân sự</span>
          </div>
          <div className="saas-metric-sub">Chỉ tiêu bổ sung toàn cty</div>
        </div>
      </div>

      {/* 3. SaaS Table Card */}
      <div className="saas-card">
        <div className="saas-card-header">
          <div>
            <h3 className="saas-card-title">Hồ Sơ Đề Xuất Tuyển Dụng Nhân Sự</h3>
            <p className="saas-card-subtitle">
              Theo dõi chi tiết vị trí, mức lương đề xuất, lý do tuyển dụng và tiến độ tiếp nhận Onboarding
            </p>
          </div>
        </div>
        <DataTable 
          columns={columns}
          data={filteredProposals}
          loading={loading}
          filters={filterToolbar}
          emptyTitle="Chưa có đề xuất tuyển dụng nào"
          emptyDescription="HR Manager hoặc Trưởng phòng có thể tạo kế hoạch tuyển dụng bổ sung nhân sự bằng nút phía trên."
        />
      </div>


      {/* 4. Modal: Create Recruitment Proposal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => !submitting && setShowCreateModal(false)}
        title="Lập Đề xuất Tuyển dụng Nhân sự"
        maxWidth="540px"
      >
        <form onSubmit={handleCreateProposal}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Vị trí / Chức danh cần tuyển <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="text"
                placeholder="VD: Senior Node.js Developer"
                value={form.positionTitle}
                onChange={(e) => setForm(prev => ({ ...prev, positionTitle: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Phòng ban tiếp nhận *
              </label>
              <select
                className="form-select"
                value={form.department}
                onChange={(e) => setForm(prev => ({ ...prev, department: e.target.value }))}
                required
                disabled={isLineManager && !isHR}
                style={{ fontSize: '12px' }}
              >
                {departments.map(d => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số lượng nhân sự cần tuyển <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="number"
                min="1"
                max="50"
                value={form.quantity}
                onChange={(e) => setForm(prev => ({ ...prev, quantity: Number(e.target.value) }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mức lương dự kiến (VNĐ)
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="1000"
                placeholder="VD: 18000000"
                value={form.expectedSalary}
                onChange={(e) => setForm(prev => ({ ...prev, expectedSalary: Number(e.target.value) }))}
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Lý do tuyển dụng *
              </label>
              <select
                className="form-select"
                value={form.reason}
                onChange={(e) => setForm(prev => ({ ...prev, reason: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                <option value="Expansion">Mở rộng quy mô kinh doanh</option>
                <option value="Replacement">Thay thế nhân sự nghỉ việc</option>
                <option value="New_Project">Phục vụ dự án công nghệ mới</option>
              </select>
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày dự kiến đi làm
              </label>
              <input
                className="form-input"
                type="date"
                value={form.expectedStartDate}
                onChange={(e) => setForm(prev => ({ ...prev, expectedStartDate: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Yêu cầu chuyên môn & Kỹ năng
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder="Kinh nghiệm làm việc, bằng cấp, ngoại ngữ, kỹ năng framework..."
              value={form.requirements}
              onChange={(e) => setForm(prev => ({ ...prev, requirements: e.target.value }))}
              style={{ fontSize: '12px', resize: 'vertical' }}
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
              {submitting ? 'Đang gửi...' : 'Gửi đề xuất tuyển dụng'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Modal: Review Requisition */}
      <Modal
        isOpen={reviewModal.isOpen}
        onClose={() => !submitting && setReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
        title={reviewModal.action === 'approve' ? 'Phê duyệt Đề xuất Tuyển dụng' : 'Từ chối Đề xuất Tuyển dụng'}
        maxWidth="460px"
      >
        <form onSubmit={handleReviewProposal}>
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Vị trí tuyển: <strong>{reviewModal.proposal?.positionTitle}</strong>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Phòng ban: {reviewModal.proposal?.department?.name} • Số lượng: <strong>{reviewModal.proposal?.quantity}</strong>
            </div>
            {reviewModal.proposal?.requirements && (
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '8px 10px', borderRadius: '4px', margin: 0 }}>
                Yêu cầu: {reviewModal.proposal?.requirements}
              </p>
            )}
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {reviewModal.action === 'approve' ? 'Ý kiến phê duyệt / Kế hoạch đăng tin' : 'Lý do từ chối tuyển dụng *'}
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder={reviewModal.action === 'approve' ? 'Đã duyệt định biên, chuyển sang bộ phận tuyển dụng...' : 'Nhập lý do không thông qua đề xuất...'}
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

      {/* 6. Modal: Onboarding */}
      <Modal
        isOpen={onboardingModal.isOpen}
        onClose={() => !submitting && setOnboardingModal({ isOpen: false, proposal: null })}
        title="Tiếp nhận Nhân sự Mới (Onboarding)"
        maxWidth="540px"
      >
        <form onSubmit={handleSubmitOnboarding}>
          <div style={{ background: 'var(--bg-elevated)', padding: '10px 14px', borderRadius: '6px', marginBottom: '14px' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Vị trí tuyển dụng: {onboardingModal.proposal?.positionTitle}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Phòng ban: {onboardingModal.proposal?.department?.name}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Họ và tên ứng viên <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="text"
                placeholder="VD: Trần Văn Mới"
                value={onboardingForm.name}
                onChange={(e) => setOnboardingForm(prev => ({ ...prev, name: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Email đăng nhập <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="email"
                placeholder="tranvanmoi@hrm.com"
                value={onboardingForm.email}
                onChange={(e) => setOnboardingForm(prev => ({ ...prev, email: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số điện thoại liên hệ
              </label>
              <input
                className="form-input"
                type="tel"
                placeholder="0987654321"
                value={onboardingForm.phone}
                onChange={(e) => setOnboardingForm(prev => ({ ...prev, phone: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại HĐLĐ ban đầu *
              </label>
              <select
                className="form-select"
                value={onboardingForm.contractType}
                onChange={(e) => setOnboardingForm(prev => ({ ...prev, contractType: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                <option value="Probation">Thử việc (2 tháng)</option>
                <option value="1 Year">Xác định thời hạn 1 năm</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Lương cơ bản khởi điểm (VNĐ) *
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="1000"
                value={onboardingForm.basicSalary}
                onChange={(e) => setOnboardingForm(prev => ({ ...prev, basicSalary: Number(e.target.value) }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày bắt đầu làm việc *
              </label>
              <input
                className="form-input"
                type="date"
                value={onboardingForm.contractStartDate}
                onChange={(e) => setOnboardingForm(prev => ({ ...prev, contractStartDate: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setOnboardingModal({ isOpen: false, proposal: null })}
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
              {submitting ? 'Đang kích hoạt...' : 'Xác nhận Onboarding'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default RecruitmentManagement;
