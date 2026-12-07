import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  LuSearch, 
  LuPlus, 
  LuPencil, 
  LuTrash2, 
  LuUsers, 
  LuShieldCheck, 
  LuBriefcase, 
  LuLandmark, 
  LuSparkles,
  LuShieldAlert,
  LuFileText,
  LuBadgeCheck,
  LuLock,
  LuLockOpen,
  LuAward,
  LuUserPlus,
  LuCheck,
  LuX,
  LuCalendar,
  LuDollarSign,
  LuClock
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

const BANK_LIST = [
  { code: 'vietcombank', name: 'Vietcombank (VCB)' },
  { code: 'techcombank', name: 'Techcombank (TCB)' },
  { code: 'bidv', name: 'BIDV' },
  { code: 'vietinbank', name: 'VietinBank' },
  { code: 'mbbank', name: 'MB Bank' },
  { code: 'agribank', name: 'Agribank' },
  { code: 'acb', name: 'ACB' },
  { code: 'tpbank', name: 'TPBank' },
  { code: 'vpbank', name: 'VPBank' },
  { code: 'sacombank', name: 'Sacombank' },
  { code: 'vib', name: 'VIB' },
  { code: 'shb', name: 'SHB' }
];

const EmployeeManagement = () => {
  const { user } = useAuth();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isSuperAdmin = user?.role === 'admin';
  const isHR = (user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự'))) || user?.permissions?.includes('manage_hr');
  const isRestrictedManager = !isSuperAdmin && !isHR;
  const isRbacView = isSuperAdmin || searchParams.get('tab') === 'rbac';
  const isFaceIdView = searchParams.get('tab') === 'faceid';

  // Sub Tab state
  const [activeSubTab, setActiveSubTab] = useState('all'); // 'all' | 'managers' | 'locked' | 'with_face' | 'without_face'
  const [activeMainTab, setActiveMainTab] = useState('employees');

  useEffect(() => {
    setActiveSubTab('all');
    setFilterRole('');
    setPage(1);
  }, [location.search]);

  // Employee State
  const [employees, setEmployees] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [loading, setLoading] = useState(true);

  // Departments list
  const [departments, setDepartments] = useState([]);

  // Modal & form states for Employee
  const [showModal, setShowModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Dialog states for Employee
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, employee: null });
  const [deleteFaceConfirm, setDeleteFaceConfirm] = useState({ isOpen: false, employee: null });

  // UC-30: Lock account modal state
  const [lockModal, setLockModal] = useState({
    isOpen: false,
    employee: null,
    lockReason: '',
    effectiveDate: new Date().toISOString().substring(0, 10),
    isLocking: true,
  });

  const [formData, setFormData] = useState({
    name: '', email: '', password: '', role: 'employee',
    department: 'IT', position: '', phone: '', basicSalary: 8000000,
    contractType: '1 Year', contractStartDate: new Date().toISOString().substring(0, 10),
    bankName: '', bankAccountNo: '', bankAccountName: '',
    permissions: [],
  });

  // UC-24: Rewards state
  const [rewards, setRewards] = useState([]);
  const [loadingRewards, setLoadingRewards] = useState(false);
  const [rewardFilterStatus, setRewardFilterStatus] = useState('ALL');
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [rewardForm, setRewardForm] = useState({
    recipientId: '',
    rewardType: 'Monthly_Excellence',
    amount: 1000000,
    reason: '',
    evidenceUrl: '',
  });
  const [rewardReviewModal, setRewardReviewModal] = useState({
    isOpen: false,
    proposal: null,
    action: 'approve',
    note: '',
  });

  // UC-26 & UC-27: Recruitment state
  const [recruitments, setRecruitments] = useState([]);
  const [loadingRecruitments, setLoadingRecruitments] = useState(false);
  const [recruitmentFilterStatus, setRecruitmentFilterStatus] = useState('ALL');
  const [showRecruitmentModal, setShowRecruitmentModal] = useState(false);
  const [recruitmentForm, setRecruitmentForm] = useState({
    positionTitle: '',
    department: '',
    quantity: 1,
    expectedSalary: 15000000,
    reason: 'Expansion',
    requirements: '',
    expectedStartDate: '',
  });
  const [recruitmentReviewModal, setRecruitmentReviewModal] = useState({
    isOpen: false,
    proposal: null,
    action: 'approve',
    note: '',
  });

  // Debounce search 400ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    fetchEmployees();
  }, [page, debouncedSearch, filterDepartment, filterRole]);

  useEffect(() => {
    fetchDepartments();
  }, []);

  const fetchDepartments = async () => {
    try {
      const res = await api.get('/departments');
      setDepartments(res.data || []);
    } catch (err) {
      console.error('Error fetching departments:', err);
    }
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const params = { page, search: debouncedSearch, limit: 12 };
      if (filterDepartment) params.department = filterDepartment;
      if (filterRole) params.role = filterRole;
      const res = await api.get('/employees', { params });
      setEmployees(res.data.employees || []);
      setTotal(res.data.total || 0);
    } catch (err) {
      console.error('Error fetching employees:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRewards = async () => {
    try {
      setLoadingRewards(true);
      const res = await api.get('/rewards');
      setRewards(res.data || []);
    } catch (err) {
      console.error('Error fetching rewards:', err);
    } finally {
      setLoadingRewards(false);
    }
  };

  const fetchRecruitments = async () => {
    try {
      setLoadingRecruitments(true);
      const res = await api.get('/recruitments');
      setRecruitments(res.data || []);
    } catch (err) {
      console.error('Error fetching recruitments:', err);
    } finally {
      setLoadingRecruitments(false);
    }
  };

  const handleCreate = () => {
    setEditingEmployee(null);
    setFormData({ 
      name: '', employeeCode: '', email: '', password: '', role: 'employee', 
      department: isHR ? (departments[0]?.name || 'IT') : (deptName || 'IT'), 
      position: 'Nhân viên', phone: '', basicSalary: 8000000, 
      contractType: '1 Year', contractStartDate: new Date().toISOString().substring(0, 10),
      bankName: '', bankAccountNo: '', bankAccountName: '', permissions: [] 
    });
    setShowModal(true);
  };

  const resolvePositionText = (emp) => {
    if (emp?.position && typeof emp.position === 'object' && emp.position.name) {
      return emp.position.name;
    }
    if (typeof emp?.position === 'string' && emp.position.trim() !== '' && !/^[0-9a-fA-F]{24}$/.test(emp.position.trim())) {
      return emp.position.trim();
    }
    if (emp?.contract?.jobTitle && !/^[0-9a-fA-F]{24}$/.test(emp.contract.jobTitle.trim())) {
      return emp.contract.jobTitle.trim();
    }
    return 'Chưa cập nhật';
  };

  const handleEdit = (emp) => {
    setEditingEmployee(emp);
    const cStartDate = emp.contract?.startDate ? new Date(emp.contract.startDate).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10);
    const posText = resolvePositionText(emp);
    setFormData({
      name: emp.name,
      employeeCode: emp.employeeCode || '',
      email: emp.email, password: '', role: emp.role,
      department: emp.department?.name || (typeof emp.department === 'string' && !/^[0-9a-fA-F]{24}$/.test(emp.department) ? emp.department : 'IT'), 
      position: posText === 'Chưa cập nhật' ? '' : posText, 
      phone: emp.phone || '',
      basicSalary: emp.contract?.basicSalary || emp.basicSalary || 8000000,
      contractType: emp.contract?.contractType || '1 Year',
      contractStartDate: cStartDate,
      bankName: emp.bankName || '',
      bankAccountNo: emp.bankAccountNo || '',
      bankAccountName: emp.bankAccountName || '',
      permissions: emp.permissions || [],
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingEmployee) {
        const { password, ...data } = formData;
        await api.put(`/employees/${editingEmployee._id}`, data);
      } else {
        await api.post('/employees', formData);
      }
      setShowModal(false);
      await fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi lưu thông tin nhân viên');
    } finally {
      setSubmitting(false);
    }
  };

  const executeDeleteEmployee = async () => {
    if (!deleteConfirm.employee) return;
    try {
      await api.delete(`/employees/${deleteConfirm.employee._id}`);
      setDeleteConfirm({ isOpen: false, employee: null });
      await fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xóa nhân viên');
    }
  };

  const executeDeleteFaceData = async () => {
    if (!deleteFaceConfirm.employee) return;
    try {
      await api.delete(`/employees/${deleteFaceConfirm.employee._id}/face`);
      setDeleteFaceConfirm({ isOpen: false, employee: null });
      await fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xóa dữ liệu khuôn mặt');
    }
  };

  // UC-30 Handlers: Lock / Unlock Employee
  const handleOpenLockModal = (emp) => {
    setLockModal({
      isOpen: true,
      employee: emp,
      lockReason: emp.lockReason || '',
      effectiveDate: new Date().toISOString().substring(0, 10),
      isLocking: emp.isActive !== false,
    });
  };

  const handleConfirmLock = async (e) => {
    e.preventDefault();
    if (!lockModal.employee) return;
    try {
      setSubmitting(true);
      await api.post(`/employees/${lockModal.employee._id}/lock`, {
        lockReason: lockModal.lockReason,
        effectiveDate: lockModal.effectiveDate,
      });
      setLockModal({ isOpen: false, employee: null, lockReason: '', effectiveDate: '', isLocking: true });
      await fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi thay đổi trạng thái tài khoản');
    } finally {
      setSubmitting(false);
    }
  };

  // UC-24 Handlers: Create & Review Reward Proposals
  const handleCreateReward = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await api.post('/rewards', rewardForm);
      setShowRewardModal(false);
      setRewardForm({
        recipientId: '',
        rewardType: 'Monthly_Excellence',
        amount: 1000000,
        reason: '',
        evidenceUrl: '',
      });
      await fetchRewards();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi tạo đề xuất khen thưởng');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewReward = async (e) => {
    e.preventDefault();
    if (!rewardReviewModal.proposal) return;
    try {
      setSubmitting(true);
      const endpoint = rewardReviewModal.action === 'approve'
        ? `/rewards/${rewardReviewModal.proposal._id}/approve`
        : `/rewards/${rewardReviewModal.proposal._id}/reject`;
      await api.post(endpoint, { reviewNote: rewardReviewModal.note });
      setRewardReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' });
      await fetchRewards();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi xét duyệt khen thưởng');
    } finally {
      setSubmitting(false);
    }
  };

  // UC-26 & UC-27 Handlers: Create & Review Recruitment Proposals
  const handleCreateRecruitment = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await api.post('/recruitments', recruitmentForm);
      setShowRecruitmentModal(false);
      setRecruitmentForm({
        positionTitle: '',
        department: departments[0]?._id || '',
        quantity: 1,
        expectedSalary: 15000000,
        reason: 'Expansion',
        requirements: '',
        expectedStartDate: '',
      });
      await fetchRecruitments();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi gửi đề xuất tuyển dụng');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewRecruitment = async (e) => {
    e.preventDefault();
    if (!recruitmentReviewModal.proposal) return;
    try {
      setSubmitting(true);
      const endpoint = recruitmentReviewModal.action === 'approve'
        ? `/recruitments/${recruitmentReviewModal.proposal._id}/approve`
        : `/recruitments/${recruitmentReviewModal.proposal._id}/reject`;
      await api.post(endpoint, { reviewNote: recruitmentReviewModal.note });
      setRecruitmentReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' });
      await fetchRecruitments();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi xét duyệt tuyển dụng');
    } finally {
      setSubmitting(false);
    }
  };

  // Metrics for Employees
  const metrics = {
    total,
    withFace: employees.filter(e => e.hasFaceData).length,
    admins: employees.filter(e => e.role === 'admin').length,
    managers: employees.filter(e => e.role === 'manager').length,
    active: employees.filter(e => e.isActive !== false).length,
    locked: employees.filter(e => e.isActive === false).length,
  };

  const displayEmployees = useMemo(() => {
    if (activeSubTab === 'locked') {
      return employees.filter(e => e.isActive === false);
    }
    if (activeSubTab === 'managers') {
      return employees.filter(e => e.role === 'manager');
    }
    if (activeSubTab === 'with_face') {
      return employees.filter(e => e.hasFaceData);
    }
    if (activeSubTab === 'without_face') {
      return employees.filter(e => !e.hasFaceData);
    }
    return employees;
  }, [employees, activeSubTab]);

  // Metrics for Rewards
  const rewardMetrics = useMemo(() => {
    const totalCount = rewards.length;
    const pendingCount = rewards.filter(r => r.status === 'pending').length;
    const approvedCount = rewards.filter(r => r.status === 'approved').length;
    const totalBonus = rewards
      .filter(r => r.status === 'approved')
      .reduce((sum, r) => sum + (r.amount || 0), 0);
    return { totalCount, pendingCount, approvedCount, totalBonus };
  }, [rewards]);

  // Metrics for Recruitment
  const recruitmentMetrics = useMemo(() => {
    const totalCount = recruitments.length;
    const pendingCount = recruitments.filter(r => r.status === 'pending').length;
    const approvedCount = recruitments.filter(r => r.status === 'approved').length;
    const totalHeadsNeeded = recruitments
      .filter(r => r.status === 'approved' || r.status === 'pending')
      .reduce((sum, r) => sum + (r.quantity || 0), 0);
    return { totalCount, pendingCount, approvedCount, totalHeadsNeeded };
  }, [recruitments]);

  // Filtered Rewards
  const filteredRewards = useMemo(() => {
    if (rewardFilterStatus === 'ALL') return rewards;
    return rewards.filter(r => r.status === rewardFilterStatus);
  }, [rewards, rewardFilterStatus]);

  // Filtered Recruitment
  const filteredRecruitments = useMemo(() => {
    if (recruitmentFilterStatus === 'ALL') return recruitments;
    return recruitments.filter(r => r.status === recruitmentFilterStatus);
  }, [recruitments, recruitmentFilterStatus]);

  // Table Columns: Employees (Restricted 5-column privacy view for non-HR Line Managers)
  const fullColumns = [
    {
      header: 'Nhân viên & Mã NV',
      key: 'name',
      render: (emp) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
              fontSize: '13px'
            }}
          >
            {emp.name?.charAt(0)?.toUpperCase()}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{emp.name}</strong>
            <span style={{
              fontSize: '11px',
              fontFamily: 'monospace',
              fontWeight: 600,
              color: 'var(--brand-primary)',
              background: 'rgba(59, 130, 246, 0.1)',
              padding: '1px 6px',
              borderRadius: '4px',
              width: 'fit-content'
            }}>
              {emp.employeeCode || '—'}
            </span>
          </div>
        </div>
      )
    },
    {
      header: 'Email & SĐT',
      key: 'contact',
      render: (emp) => (
        <div style={{ fontSize: '13px' }}>
          <div style={{ color: 'var(--text-primary)' }}>{emp.email}</div>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {emp.phone || 'Chưa cập nhật SĐT'}
          </span>
        </div>
      )
    },
    {
      header: 'Phòng ban & Vị trí',
      key: 'department',
      render: (emp) => (
        <div style={{ fontSize: '13px' }}>
          <strong style={{ color: 'var(--text-primary)' }}>
            {emp.department?.name || (typeof emp.department === 'string' && !/^[0-9a-fA-F]{24}$/.test(emp.department) ? emp.department : 'Chưa phân bổ')}
          </strong>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {resolvePositionText(emp)}
          </div>
        </div>
      )
    },
    {
      header: 'Hợp đồng & Lương CB',
      key: 'contract',
      render: (emp) => {
        const cType = emp.contract?.contractType || '1 Year';
        return (
          <div style={{ fontSize: '13px' }}>
            <span 
              style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: '4px',
                background: cType === 'Probation' ? 'var(--status-warning-bg)' : cType === 'Indefinite' ? 'rgba(168, 85, 247, 0.12)' : 'var(--status-info-bg)',
                color: cType === 'Probation' ? 'var(--status-warning-text)' : cType === 'Indefinite' ? '#c084fc' : 'var(--status-info-text)',
                border: `1px solid ${cType === 'Probation' ? 'var(--status-warning-border)' : cType === 'Indefinite' ? 'rgba(168, 85, 247, 0.25)' : 'var(--status-info-border)'}`
              }}
            >
              {cType === 'Probation' ? 'Thử việc' : cType === '1 Year' ? 'HĐ 1 Năm' : cType === '3 Years' ? 'HĐ 3 Năm' : cType === 'Indefinite' ? 'Vô thời hạn' : cType}
            </span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
              {(emp.contract?.basicSalary || emp.basicSalary || 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
        );
      }
    },
    {
      header: 'Vai trò & Quyền hạn',
      key: 'role',
      render: (emp) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
          <StatusBadge status={emp.role} size="sm" />
          {emp.permissions?.length > 0 && (
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              {emp.permissions.includes('manage_salary') && (
                <span style={{ fontSize: '10px', fontWeight: 600, padding: '1px 6px', borderRadius: '4px', background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb', border: '1px solid rgba(37, 99, 235, 0.25)' }}>
                  Quyền Lương
                </span>
              )}
              {emp.permissions.includes('manage_hr') && (
                <span style={{ fontSize: '10px', fontWeight: 600, padding: '1px 6px', borderRadius: '4px', background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed', border: '1px solid rgba(124, 58, 237, 0.25)' }}>
                  Quyền Nhân sự
                </span>
              )}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Trạng thái',
      key: 'isActive',
      render: (emp) => (
        <div>
          {emp.isActive !== false ? (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: 'rgba(34, 197, 94, 0.12)',
              color: '#4ade80',
              border: '1px solid rgba(34, 197, 94, 0.25)'
            }}>
              <LuCheck size={12} />
              Hoạt động
            </span>
          ) : (
            <div>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#f87171',
                border: '1px solid rgba(239, 68, 68, 0.25)'
              }}>
                <LuLock size={12} />
                Đã khóa
              </span>
              {emp.lockReason && (
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={emp.lockReason}>
                  Lý do: {emp.lockReason}
                </div>
              )}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Sinh trắc Face ID',
      key: 'hasFaceData',
      render: (emp) => (
        <div>
          {emp.hasFaceData ? (
            <button
              type="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'var(--status-success-bg)',
                color: 'var(--status-success-text)',
                border: '1px solid var(--status-success-border)',
                cursor: isHR ? 'pointer' : 'default'
              }}
              title={isHR ? 'Nhấn để xóa / reset Face ID' : 'Đã đăng ký Face ID'}
              onClick={() => isHR && setDeleteFaceConfirm({ isOpen: true, employee: emp })}
            >
              <LuBadgeCheck size={13} />
              <span>Đã đăng ký {isHR && '✕'}</span>
            </button>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 500,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              Chưa có
            </span>
          )}
        </div>
      )
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (emp) => {
        const isSelfAccount = String(emp._id) === String(user?._id);
        const isLastSuperAdmin = emp.role === 'admin' && metrics.admins <= 1;
        return (
          <div style={{ display: 'flex', gap: '6px' }}>
            {(isHR || isSuperAdmin) && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                onClick={() => handleEdit(emp)}
                title={isRbacView ? "Chỉnh sửa vai trò & phân quyền" : "Sửa hồ sơ & hợp đồng"}
              >
                <LuPencil size={12} />
                <span>{isRbacView ? 'Phân quyền' : 'Sửa'}</span>
              </button>
            )}

            {/* UC-30: Lock / Unlock Button for Admin */}
            {user?.role === 'admin' && emp.role !== 'admin' && !isSelfAccount && (
              <button
                type="button"
                className={emp.isActive !== false ? "btn btn-secondary" : "btn btn-primary"}
                style={{
                  padding: '3px 8px',
                  fontSize: '11px',
                  height: '26px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  borderColor: emp.isActive !== false ? 'rgba(239, 68, 68, 0.4)' : undefined,
                  color: emp.isActive !== false ? '#f87171' : undefined
                }}
                onClick={() => handleOpenLockModal(emp)}
                title={emp.isActive !== false ? "Khóa tài khoản" : "Mở khóa tài khoản"}
              >
                {emp.isActive !== false ? <LuLock size={12} /> : <LuLockOpen size={12} />}
                <span>{emp.isActive !== false ? 'Khóa' : 'Mở'}</span>
              </button>
            )}

            {user?.role === 'admin' && !isSelfAccount && !isLastSuperAdmin && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center' }}
                onClick={() => setDeleteConfirm({ isOpen: true, employee: emp })}
                title="Xóa tài khoản"
              >
                <LuTrash2 size={12} />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  const restrictedManagerColumns = [
    fullColumns[0], // Nhân viên & Mã NV
    {
      ...fullColumns[1],
      header: 'Liên hệ',
    },
    {
      header: 'Chức vụ',
      key: 'position',
      render: (emp) => {
        const posLabel =
          (typeof emp.position === 'object' && emp.position?.name)
            ? emp.position.name
            : (emp.role === 'manager' ? 'Trưởng phòng' : emp.role === 'admin' ? 'Quản trị viên' : resolvePositionText(emp));
        return (
          <span
            style={{
              fontSize: '12.5px',
              fontWeight: emp.role === 'manager' ? 600 : 500,
              color: emp.role === 'manager' ? 'var(--brand-primary)' : 'var(--text-primary)',
            }}
          >
            {posLabel}
          </span>
        );
      },
    },
    {
      header: 'Trạng thái',
      key: 'isActive',
      render: (emp) => (
        <div>
          {emp.isActive !== false ? (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: 'rgba(34, 197, 94, 0.12)',
              color: '#4ade80',
              border: '1px solid rgba(34, 197, 94, 0.25)'
            }}>
              <LuCheck size={12} />
              Hoạt động
            </span>
          ) : (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#f87171',
              border: '1px solid rgba(239, 68, 68, 0.25)'
            }}>
              <LuLock size={12} />
              Đã khóa
            </span>
          )}
        </div>
      )
    },
    {
      header: 'Face ID',
      key: 'hasFaceData',
      render: (emp) => (
        <div>
          {emp.hasFaceData ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'var(--status-success-bg)',
                color: 'var(--status-success-text)',
                border: '1px solid var(--status-success-border)',
              }}
            >
              <LuBadgeCheck size={13} />
              <span>Đã đăng ký</span>
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 500,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              Chưa đăng ký
            </span>
          )}
        </div>
      ),
    },
  ];

  const columns = isRestrictedManager ? restrictedManagerColumns : fullColumns;

  // Table Columns: Rewards (UC-24)
  const rewardColumns = [
    {
      header: '1. Nhân viên nhận thưởng',
      key: 'recipient',
      render: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
              fontSize: '12px'
            }}
          >
            {row.recipient?.name?.charAt(0)?.toUpperCase()}
          </div>
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
              {row.recipient?.name || '—'}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {row.recipient?.employeeCode || '—'} • {row.department?.name || 'Phòng ban'}
            </div>
          </div>
        </div>
      )
    },
    {
      header: '2. Loại thưởng & Số tiền',
      key: 'rewardInfo',
      render: (row) => {
        const typeLabels = {
          KPI: 'Thưởng KPI',
          Project: 'Thưởng Dự án',
          Monthly_Excellence: 'Xuất sắc tháng',
          Special_Contribution: 'Cống hiến đặc biệt',
        };
        return (
          <div>
            <span style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'rgba(59, 130, 246, 0.15)',
              color: '#60a5fa',
              border: '1px solid rgba(59, 130, 246, 0.3)'
            }}>
              {typeLabels[row.rewardType] || row.rewardType}
            </span>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#4ade80', marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
              {row.amount?.toLocaleString('vi-VN')} đ
            </div>
          </div>
        );
      }
    },
    {
      header: '3. Lý do & Thành tích',
      key: 'reason',
      render: (row) => (
        <div style={{ maxWidth: '280px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-primary)', whiteSpace: 'normal', lineHeight: 1.4 }}>
            {row.reason}
          </div>
          {row.evidenceUrl && (
            <a 
              href={row.evidenceUrl} 
              target="_blank" 
              rel="noreferrer"
              style={{ fontSize: '11px', color: 'var(--brand-primary)', textDecoration: 'underline', marginTop: '2px', display: 'inline-block' }}
            >
              Xem minh chứng đính kèm ↗
            </a>
          )}
        </div>
      )
    },
    {
      header: '4. Người đề xuất',
      key: 'proposer',
      render: (row) => (
        <div style={{ fontSize: '12px' }}>
          <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{row.proposer?.name || 'Quản lý'}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {new Date(row.createdAt).toLocaleDateString('vi-VN')}
          </div>
        </div>
      )
    },
    {
      header: '5. Trạng thái',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} size="sm" />
          {row.reviewNote && (
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }} title={row.reviewNote}>
              Ghi chú: {row.reviewNote}
            </div>
          )}
        </div>
      )
    },
    {
      header: '6. Thao tác',
      key: 'actions',
      render: (row) => {
        if (row.status !== 'pending') {
          return <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Đã xử lý</span>;
        }
        if (!isHR) {
          return <span style={{ fontSize: '11px', color: 'var(--status-warning-text)' }}>Chờ duyệt</span>;
        }
        return (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '2px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setRewardReviewModal({ isOpen: true, proposal: row, action: 'approve', note: '' })}
            >
              <LuCheck size={12} />
              <span>Duyệt</span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ padding: '2px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setRewardReviewModal({ isOpen: true, proposal: row, action: 'reject', note: '' })}
            >
              <LuX size={12} />
              <span>Từ chối</span>
            </button>
          </div>
        );
      }
    }
  ];

  // Table Columns: Recruitment (UC-26, UC-27)
  const recruitmentColumns = [
    {
      header: '1. Vị trí & Phòng ban',
      key: 'position',
      render: (row) => (
        <div>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{row.positionTitle}</strong>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {row.department?.name || 'Phòng ban'}
          </div>
        </div>
      )
    },
    {
      header: '2. Định biên & Lương dự kiến',
      key: 'qty_salary',
      render: (row) => (
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Số lượng: <span style={{ color: 'var(--brand-primary)', fontWeight: 700 }}>{row.quantity}</span> nhân sự
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            Dự kiến: {row.expectedSalary ? `${row.expectedSalary.toLocaleString('vi-VN')} đ` : 'Thỏa thuận'}
          </div>
        </div>
      )
    },
    {
      header: '3. Lý do tuyển dụng',
      key: 'reason',
      render: (row) => {
        const reasonMap = {
          Replacement: { label: 'Thay thế nhân sự', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.3)' },
          Expansion: { label: 'Mở rộng quy mô', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.15)', border: 'rgba(59, 130, 246, 0.3)' },
          New_Project: { label: 'Dự án mới', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)', border: 'rgba(16, 185, 129, 0.3)' },
        };
        const conf = reasonMap[row.reason] || { label: row.reason, color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)', border: 'rgba(148, 163, 184, 0.3)' };
        return (
          <span style={{
            fontSize: '11px',
            fontWeight: 600,
            padding: '2px 8px',
            borderRadius: '4px',
            background: conf.bg,
            color: conf.color,
            border: `1px solid ${conf.border}`
          }}>
            {conf.label}
          </span>
        );
      }
    },
    {
      header: '4. Yêu cầu & Ngày đi làm',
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
      header: '5. Người lập & Ngày',
      key: 'proposer',
      render: (row) => (
        <div style={{ fontSize: '12px' }}>
          <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{row.proposer?.name || 'Quản lý'}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {new Date(row.createdAt).toLocaleDateString('vi-VN')}
          </div>
        </div>
      )
    },
    {
      header: '6. Trạng thái',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} size="sm" />
          {row.reviewNote && (
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }} title={row.reviewNote}>
              {row.reviewNote}
            </div>
          )}
        </div>
      )
    },
    {
      header: '7. Thao tác',
      key: 'actions',
      render: (row) => {
        if (row.status !== 'pending') {
          return <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Đã xử lý</span>;
        }
        if (!isHR) {
          return <span style={{ fontSize: '11px', color: 'var(--status-warning-text)' }}>Chờ duyệt</span>;
        }
        return (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '2px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setRecruitmentReviewModal({ isOpen: true, proposal: row, action: 'approve', note: '' })}
            >
              <LuCheck size={12} />
              <span>Duyệt</span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ padding: '2px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setRecruitmentReviewModal({ isOpen: true, proposal: row, action: 'reject', note: '' })}
            >
              <LuX size={12} />
              <span>Từ chối</span>
            </button>
          </div>
        );
      }
    }
  ];

  // Integrated Filter Toolbar: Employees
  const employeeFilterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <div style={{ position: 'relative', minWidth: '220px', maxWidth: '320px', flex: 1 }}>
        <LuSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
        <input 
          type="text" 
          className="form-input" 
          placeholder="Tìm theo tên, mã NV, email..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ paddingLeft: '32px', height: '32px', fontSize: '12px' }}
        />
      </div>

      {(isHR || isSuperAdmin) && (
        <select 
          className="form-select" 
          value={filterDepartment} 
          onChange={(e) => { setFilterDepartment(e.target.value); setPage(1); }}
          style={{ width: 'auto', minWidth: '140px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
        >
          <option value="">Tất cả phòng ban</option>
          {departments.map(d => (
            <option key={d._id} value={d.name}>{d.name}</option>
          ))}
          {departments.length === 0 && (
            <>
              <option value="IT">Phòng IT</option>
              <option value="HR">Phòng HR</option>
              <option value="Accounting">Phòng Kế toán</option>
              <option value="Marketing">Phòng Marketing</option>
            </>
          )}
        </select>
      )}

      <select 
        className="form-select" 
        value={filterRole} 
        onChange={(e) => { setFilterRole(e.target.value); setPage(1); }}
        style={{ width: 'auto', minWidth: '130px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="">Tất cả vai trò</option>
        <option value="employee">Employee</option>
        <option value="manager">Manager</option>
        <option value="admin">Admin</option>
      </select>
    </div>
  );

  // Integrated Filter Toolbar: Rewards
  const rewardFilterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <select
        className="form-select"
        value={rewardFilterStatus}
        onChange={(e) => setRewardFilterStatus(e.target.value)}
        style={{ width: 'auto', minWidth: '150px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="pending">Chờ phê duyệt</option>
        <option value="approved">Đã phê duyệt</option>
        <option value="rejected">Đã từ chối</option>
      </select>
    </div>
  );

  // Integrated Filter Toolbar: Recruitment
  const recruitmentFilterToolbar = (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <select
        className="form-select"
        value={recruitmentFilterStatus}
        onChange={(e) => setRecruitmentFilterStatus(e.target.value)}
        style={{ width: 'auto', minWidth: '150px', height: '32px', fontSize: '12px', padding: '4px 8px' }}
      >
        <option value="ALL">Tất cả trạng thái</option>
        <option value="pending">Chờ phê duyệt</option>
        <option value="approved">Đã phê duyệt</option>
        <option value="rejected">Đã từ chối</option>
      </select>
    </div>
  );

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
          <div>
            <div className="saas-hero-badge">
              {isRbacView ? <LuShieldCheck size={12} /> : <LuUsers size={12} />}
              <span>{isRbacView ? 'Quản Trị Hệ Thống & Phân Quyền (RBAC)' : (isFaceIdView ? 'Giám Sát Chấm Công & Sinh Trắc Học' : 'Quản Trị Nhân Sự Doanh Nghiệp')}</span>
            </div>
            <h1 className="saas-hero-title">
              {isRbacView 
                ? 'Phân Quyền Hệ Thống & Kiểm Soát Vai Trò (RBAC)' 
                : (isFaceIdView
                    ? 'Quản Lý Sinh Trắc Học Face ID'
                    : (!isHR && deptName ? `Nhân Viên Phòng ${deptName}` : 'Quản Lý Hồ Sơ Nhân Viên'))}
            </h1>
            <p className="saas-hero-subtitle">
              {isRbacView 
                ? 'Phân cấp vai trò hệ thống (Admin, Manager, Employee), cấp quyền tính lương (manage_salary) và kiểm soát trạng thái khóa tài khoản.' 
                : (isFaceIdView 
                    ? 'Kiểm tra trạng thái kích hoạt nhận diện khuôn mặt AI, đối soát dữ liệu sinh trắc học và hỗ trợ nhân sự làm mới Face ID.' 
                    : 'Quản lý thông tin hồ sơ nhân viên, chức danh, phòng ban công tác và trạng thái tài khoản làm việc.')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {isHR && !isSuperAdmin && !isRbacView && (
              <button 
                type="button"
                className="btn btn-primary"
                onClick={handleCreate}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
              >
                <LuPlus size={15} />
                <span>Thêm nhân viên mới</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. SaaS Pill Tabs */}
      <div className="saas-pill-tabs" style={{ marginBottom: '16px' }}>
        <button
          type="button"
          onClick={() => { setActiveSubTab('all'); setFilterRole(''); }}
          className={`saas-pill-tab ${activeSubTab === 'all' ? 'active' : ''}`}
        >
          <LuUsers size={14} />
          <span>{isRbacView ? 'Tất cả tài khoản' : 'Tất cả nhân sự'}</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeSubTab === 'all' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeSubTab === 'all' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {total}
          </span>
        </button>

        {isRbacView ? (
          <>
            <button
              type="button"
              onClick={() => { setActiveSubTab('managers'); setFilterRole('manager'); }}
              className={`saas-pill-tab ${activeSubTab === 'managers' ? 'active' : ''}`}
            >
              <LuShieldCheck size={14} />
              <span>Cấp Quản lý (Manager)</span>
              <span style={{ 
                fontSize: '11px', 
                padding: '1px 8px', 
                borderRadius: '10px', 
                background: activeSubTab === 'managers' ? '#4f46e5' : 'var(--bg-glass-hover)', 
                color: activeSubTab === 'managers' ? '#fff' : 'var(--text-secondary)',
                fontWeight: 700 
              }}>
                {metrics.managers}
              </span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveSubTab('locked'); setFilterRole(''); }}
              className={`saas-pill-tab ${activeSubTab === 'locked' ? 'active' : ''}`}
            >
              <LuLock size={14} />
              <span>Tài khoản đã khóa</span>
              <span style={{ 
                fontSize: '11px', 
                padding: '1px 8px', 
                borderRadius: '10px', 
                background: activeSubTab === 'locked' ? '#4f46e5' : 'var(--bg-glass-hover)', 
                color: activeSubTab === 'locked' ? '#fff' : 'var(--text-secondary)',
                fontWeight: 700 
              }}>
                {metrics.locked}
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setActiveSubTab('with_face')}
              className={`saas-pill-tab ${activeSubTab === 'with_face' ? 'active' : ''}`}
            >
              <LuSparkles size={14} />
              <span>Đã kích hoạt Face ID</span>
              <span style={{ 
                fontSize: '11px', 
                padding: '1px 8px', 
                borderRadius: '10px', 
                background: activeSubTab === 'with_face' ? '#4f46e5' : 'var(--bg-glass-hover)', 
                color: activeSubTab === 'with_face' ? '#fff' : 'var(--text-secondary)',
                fontWeight: 700 
              }}>
                {metrics.withFace}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('without_face')}
              className={`saas-pill-tab ${activeSubTab === 'without_face' ? 'active' : ''}`}
            >
              <LuUsers size={14} />
              <span>Chưa có Face ID</span>
              <span style={{ 
                fontSize: '11px', 
                padding: '1px 8px', 
                borderRadius: '10px', 
                background: activeSubTab === 'without_face' ? '#4f46e5' : 'var(--bg-glass-hover)', 
                color: activeSubTab === 'without_face' ? '#fff' : 'var(--text-secondary)',
                fontWeight: 700 
              }}>
                {Math.max(0, total - metrics.withFace)}
              </span>
            </button>
          </>
        )}
      </div>

      {/* Operational 1-Line Stat Strip */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', 
          gap: '12px',
          background: 'var(--bg-surface)', 
          border: '1px solid var(--border-subtle)', 
          borderRadius: '8px', 
          padding: '12px 16px',
          marginBottom: '16px'
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {isRbacView ? 'Tổng số tài khoản' : 'Tổng số nhân sự'}
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {total} {isRbacView ? 'tài khoản' : 'nhân viên'}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Đang hoạt động
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#4ade80', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {metrics.active} {isRbacView ? 'tài khoản' : 'nhân sự'}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Đã khóa
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#f87171', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {metrics.locked} tài khoản
          </div>
        </div>

        {isRbacView ? (
          <div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Cấp Quản trị (Admin)
            </div>
            <div style={{ fontSize: '18px', fontWeight: 700, color: '#38bdf8', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
              {metrics.admins} tài khoản
            </div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Face ID kích hoạt
            </div>
            <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
              {metrics.withFace} người
            </div>
          </div>
        )}

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Cấp Quản lý (Manager)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {metrics.managers} người
          </div>
        </div>
      </div>

      {/* Dense Data Table: Employees */}
      <DataTable 
        columns={columns}
        data={displayEmployees}
        loading={loading}
        filters={employeeFilterToolbar}
        emptyTitle="Không tìm thấy hồ sơ nhân sự nào"
        emptyDescription="Không có tài khoản nào phù hợp với bộ lọc và từ khóa tìm kiếm."
      />



      {/* 4. Modal: Create & Edit Employee */}
      <Modal
        isOpen={showModal}
        onClose={() => !submitting && setShowModal(false)}
        title={editingEmployee ? (isRbacView ? 'Cập nhật Tài khoản & Phân quyền (RBAC)' : 'Chỉnh sửa Hồ sơ & Hợp đồng Nhân sự') : 'Thêm Nhân viên & Hợp đồng Mới'}
        maxWidth="620px"
      >
        <form onSubmit={handleSubmit}>
          {/* Section 1: Personal & Account */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Họ và tên nhân viên <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                pattern="^[a-zA-ZÀ-ỹ\s]+$" 
                title="Tên chỉ được chứa chữ cái và khoảng trắng" 
                required 
                placeholder="VD: Nguyễn Văn A"
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mã nhân viên (Chuẩn NV + Năm + STT)
              </label>
              <input 
                className="form-input" 
                value={formData.employeeCode || ''} 
                onChange={(e) => setFormData({ ...formData, employeeCode: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} 
                placeholder="Tự động cấp (VD: NV260001)"
                style={{ fontFamily: 'monospace', fontWeight: 600 }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Email đăng nhập <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="email" 
                value={formData.email} 
                onChange={(e) => setFormData({ ...formData, email: e.target.value })} 
                required 
                placeholder="name@company.com" 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                {editingEmployee ? 'Mật khẩu mới (Để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo *'}
              </label>
              <input 
                className="form-input" 
                type="password" 
                value={formData.password} 
                onChange={(e) => setFormData({ ...formData, password: e.target.value })} 
                placeholder={editingEmployee ? '••••••••' : 'Tối thiểu 6 ký tự'} 
                required={!editingEmployee} 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số điện thoại liên hệ
              </label>
              <input 
                className="form-input" 
                type="tel" 
                value={formData.phone} 
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })} 
                placeholder="0912345678" 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Phòng ban làm việc *
              </label>
              <select 
                className="form-select" 
                value={formData.department} 
                onChange={(e) => setFormData({ ...formData, department: e.target.value })} 
                disabled={!isHR && !isSuperAdmin}
              >
                {departments.map(d => (
                  <option key={d._id} value={d.name}>{d.name}</option>
                ))}
                {departments.length === 0 && (
                  <>
                    <option value="IT">Phòng IT</option>
                    <option value="HR">Phòng HR</option>
                    <option value="Accounting">Phòng Kế toán</option>
                    <option value="Marketing">Phòng Marketing</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Chức danh / Vị trí
              </label>
              <input 
                className="form-input" 
                type="text" 
                placeholder="VD: Senior Developer" 
                value={formData.position} 
                onChange={(e) => setFormData({ ...formData, position: e.target.value })} 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Vai trò truy cập (Role) *
              </label>
              <select 
                className="form-select" 
                value={formData.role} 
                onChange={(e) => setFormData({ ...formData, role: e.target.value })} 
                disabled={
                  user?.role !== 'admin' ||
                  (editingEmployee && String(editingEmployee._id) === String(user?._id)) ||
                  (editingEmployee?.role === 'admin' && metrics.admins <= 1)
                }
              >
                <option value="employee">Employee (Nhân viên)</option>
                <option value="manager">Manager (Quản lý bộ phận)</option>
                {user?.role === 'admin' && <option value="admin">Admin (Quản trị hệ thống)</option>}
              </select>
              {editingEmployee && (String(editingEmployee._id) === String(user?._id) || (editingEmployee.role === 'admin' && metrics.admins <= 1)) && (
                <span style={{ fontSize: '10.5px', color: 'var(--status-warning-text)', display: 'block', marginTop: '4px' }}>
                  Bảo mật: Không thể tự hạ quyền hoặc thay đổi Super Admin cuối cùng.
                </span>
              )}
            </div>
          </div>

          {/* Section 2: Contract */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', margin: '16px 0 12px', paddingTop: '12px' }}>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '10px' }}>
              Hợp đồng Lao động & Lương
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Loại hợp đồng
                </label>
                <select 
                  className="form-select" 
                  value={formData.contractType} 
                  onChange={(e) => setFormData({ ...formData, contractType: e.target.value })}
                >
                  <option value="Probation">Thử việc (2 tháng)</option>
                  <option value="1 Year">Xác định thời hạn 1 năm</option>
                  <option value="3 Years">Xác định thời hạn 3 năm</option>
                  <option value="Indefinite">Hợp đồng Không xác định thời hạn</option>
                </select>
              </div>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Ngày bắt đầu hiệu lực
                </label>
                <input 
                  className="form-input" 
                  type="date" 
                  value={formData.contractStartDate} 
                  onChange={(e) => setFormData({ ...formData, contractStartDate: e.target.value })} 
                />
              </div>
            </div>

            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Lương cơ bản hợp đồng (VNĐ) *
              </label>
              <input 
                className="form-input" 
                type="number" 
                min="0" 
                step="1000" 
                value={formData.basicSalary} 
                onChange={(e) => setFormData({ ...formData, basicSalary: Number(e.target.value) })} 
                required 
              />
            </div>
          </div>

          {/* Section 3: Banking */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', margin: '16px 0 12px', paddingTop: '12px' }}>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '10px' }}>
              Tài khoản Ngân hàng (Chi trả lương)
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Ngân hàng thụ hưởng
                </label>
                <select 
                  className="form-select" 
                  value={formData.bankName} 
                  onChange={(e) => setFormData({ 
                    ...formData, 
                    bankName: e.target.value, 
                    bankAccountName: formData.bankAccountName || formData.name?.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/Đ/g, "D").replace(/đ/g, "d") 
                  })}
                >
                  <option value="">-- Chọn ngân hàng --</option>
                  {BANK_LIST.map(bank => (
                    <option key={bank.code} value={bank.code}>{bank.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Số tài khoản
                </label>
                <input 
                  className="form-input" 
                  type="text" 
                  placeholder="Nhập số tài khoản..." 
                  value={formData.bankAccountNo} 
                  onChange={(e) => setFormData({ ...formData, bankAccountNo: e.target.value.replace(/\D/g, '') })} 
                />
              </div>
            </div>

            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Tên chủ tài khoản (Viết hoa không dấu)
              </label>
              <input 
                className="form-input" 
                type="text" 
                placeholder="VD: NGUYEN VAN A"
                value={formData.bankAccountName} 
                onChange={(e) => setFormData({ ...formData, bankAccountName: e.target.value.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/Đ/g, "D").replace(/đ/g, "d") })} 
              />
            </div>
          </div>

          {/* Section 4: Admin RBAC Permissions */}
          {user?.role === 'admin' && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', margin: '16px 0 12px', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Quyền hạn nghiệp vụ đặc biệt (RBAC Permissions)
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={formData.permissions.includes('manage_salary')}
                    onChange={(e) => {
                      const hasPerm = formData.permissions.includes('manage_salary');
                      let newPerms = [...formData.permissions];
                      if (e.target.checked && !hasPerm) {
                        newPerms.push('manage_salary');
                      } else if (!e.target.checked && hasPerm) {
                        newPerms = newPerms.filter(p => p !== 'manage_salary');
                      }
                      setFormData({ ...formData, permissions: newPerms });
                    }}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
                  />
                  <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                    Cấp quyền Quản lý & Tính Lương (manage_salary)
                  </strong>
                </label>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0 24px' }}>
                  Cho phép tài khoản tính bảng lương, điều chỉnh thưởng/khấu trừ, khóa sổ và công bố bảng lương.
                </p>
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={formData.permissions.includes('manage_hr')}
                    onChange={(e) => {
                      const hasPerm = formData.permissions.includes('manage_hr');
                      let newPerms = [...formData.permissions];
                      if (e.target.checked && !hasPerm) {
                        newPerms.push('manage_hr');
                      } else if (!e.target.checked && hasPerm) {
                        newPerms = newPerms.filter(p => p !== 'manage_hr');
                      }
                      setFormData({ ...formData, permissions: newPerms });
                    }}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
                  />
                  <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                    Cấp quyền Quản trị Nhân sự (manage_hr)
                  </strong>
                </label>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0 24px' }}>
                  Cho phép quản lý hồ sơ nhân sự, hợp đồng lao động, ca làm việc và dữ liệu sinh trắc học Face ID.
                </p>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setShowModal(false)}
              disabled={submitting}
              style={{ fontSize: '13px' }}
            >
              Hủy bỏ
            </button>
            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={submitting}
              style={{ fontSize: '13px' }}
            >
              {submitting ? 'Đang lưu...' : (editingEmployee ? 'Cập nhật hồ sơ' : 'Tạo mới nhân viên')}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Modal: Lock / Unlock Employee Account (UC-30) */}
      <Modal
        isOpen={lockModal.isOpen}
        onClose={() => !submitting && setLockModal({ isOpen: false, employee: null, lockReason: '', effectiveDate: '', isLocking: true })}
        title={lockModal.isLocking ? 'Vô hiệu hóa tài khoản nhân viên' : 'Mở khóa tài khoản nhân viên'}
        maxWidth="480px"
      >
        <form onSubmit={handleConfirmLock}>
          <div style={{ padding: '8px 0 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', background: 'var(--bg-elevated)', padding: '10px 14px', borderRadius: '6px' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: lockModal.isLocking ? 'rgba(239, 68, 68, 0.2)' : 'rgba(34, 197, 94, 0.2)', color: lockModal.isLocking ? '#f87171' : '#4ade80', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {lockModal.isLocking ? <LuLock size={18} /> : <LuLockOpen size={18} />}
              </div>
              <div>
                <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{lockModal.employee?.name}</strong>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {lockModal.employee?.employeeCode} • {lockModal.employee?.email}
                </div>
              </div>
            </div>

            {lockModal.isLocking ? (
              <>
                <div style={{ marginBottom: '12px' }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Lý do vô hiệu hóa tài khoản <span style={{ color: 'var(--status-danger-text)' }}>*</span>
                  </label>
                  <textarea
                    className="form-input"
                    rows="3"
                    placeholder="VD: Nhân viên thôi việc / Tạm đình chỉ công tác / Hết hạn hợp đồng..."
                    value={lockModal.lockReason}
                    onChange={(e) => setLockModal(prev => ({ ...prev, lockReason: e.target.value }))}
                    required
                    style={{ fontSize: '12px', resize: 'vertical' }}
                  />
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                    {['Nghỉ việc theo nguyện vọng', 'Kỷ luật đình chỉ công tác', 'Hết hạn HĐLĐ không tái ký', 'Rà soát an ninh hệ thống'].map(reason => (
                      <button
                        key={reason}
                        type="button"
                        style={{ fontSize: '10px', padding: '2px 6px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '4px', color: 'var(--text-secondary)', cursor: 'pointer' }}
                        onClick={() => setLockModal(prev => ({ ...prev, lockReason: reason }))}
                      >
                        + {reason}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Ngày hiệu lực khóa
                  </label>
                  <input
                    className="form-input"
                    type="date"
                    value={lockModal.effectiveDate}
                    onChange={(e) => setLockModal(prev => ({ ...prev, effectiveDate: e.target.value }))}
                    style={{ fontSize: '12px' }}
                  />
                </div>

                <div style={{ fontSize: '11px', color: '#f87171', background: 'rgba(239, 68, 68, 0.1)', padding: '8px 10px', borderRadius: '4px', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                  ⚠️ Tài khoản sẽ bị chặn đăng nhập và toàn bộ phiên làm việc của nhân viên sẽ bị thu hồi ngay lập tức.
                </div>
              </>
            ) : (
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 12px' }}>
                Bạn có chắc chắn muốn mở khóa lại tài khoản cho nhân viên này? Sau khi mở khóa, nhân viên sẽ có thể đăng nhập và chấm công bình thường.
              </p>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setLockModal({ isOpen: false, employee: null, lockReason: '', effectiveDate: '', isLocking: true })}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className={lockModal.isLocking ? "btn btn-danger" : "btn btn-primary"}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              {submitting ? 'Đang xử lý...' : (lockModal.isLocking ? 'Xác nhận khóa tài khoản' : 'Mở khóa tài khoản')}
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Modal: Create Reward Proposal (UC-24) */}
      <Modal
        isOpen={showRewardModal}
        onClose={() => !submitting && setShowRewardModal(false)}
        title="Lập Đề xuất Khen thưởng Nhân viên"
        maxWidth="520px"
      >
        <form onSubmit={handleCreateReward}>
          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Nhân viên nhận khen thưởng <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <select
              className="form-select"
              value={rewardForm.recipientId}
              onChange={(e) => setRewardForm(prev => ({ ...prev, recipientId: e.target.value }))}
              required
              style={{ fontSize: '12px' }}
            >
              <option value="">-- Chọn nhân viên trong danh sách --</option>
              {employees.filter(e => e.isActive !== false).map(emp => (
                <option key={emp._id} value={emp._id}>
                  {emp.name} ({emp.employeeCode || 'NV'}) — {emp.department?.name || emp.department || 'Phòng ban'}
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
                value={rewardForm.rewardType}
                onChange={(e) => setRewardForm(prev => ({ ...prev, rewardType: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                <option value="Monthly_Excellence">Xuất sắc của tháng</option>
                <option value="KPI">Đạt / Vượt KPI cam kết</option>
                <option value="Project">Hoàn thành dự án vượt tiến độ</option>
                <option value="Special_Contribution">Cống hiến đặc biệt</option>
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
                value={rewardForm.amount}
                onChange={(e) => setRewardForm(prev => ({ ...prev, amount: Number(e.target.value) }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Lý do & Thành tích cụ thể <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder="Mô tả chi tiết thành tích công việc, đóng góp hoặc kết quả nổi bật..."
              value={rewardForm.reason}
              onChange={(e) => setRewardForm(prev => ({ ...prev, reason: e.target.value }))}
              required
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Đường link minh chứng / Tài liệu đính kèm
            </label>
            <input
              className="form-input"
              type="url"
              placeholder="https://drive.google.com/..."
              value={rewardForm.evidenceUrl}
              onChange={(e) => setRewardForm(prev => ({ ...prev, evidenceUrl: e.target.value }))}
              style={{ fontSize: '12px' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowRewardModal(false)}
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

      {/* 7. Modal: Review Reward Proposal (Approve / Reject) */}
      <Modal
        isOpen={rewardReviewModal.isOpen}
        onClose={() => !submitting && setRewardReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
        title={rewardReviewModal.action === 'approve' ? 'Phê duyệt Khen thưởng' : 'Từ chối Đề xuất Khen thưởng'}
        maxWidth="460px"
      >
        <form onSubmit={handleReviewReward}>
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Nhân sự: <strong>{rewardReviewModal.proposal?.recipient?.name}</strong>
            </div>
            <div style={{ fontSize: '13px', color: '#4ade80', fontWeight: 700, marginBottom: '8px' }}>
              Số tiền thưởng: {rewardReviewModal.proposal?.amount?.toLocaleString('vi-VN')} đ
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '8px', borderRadius: '4px', margin: 0 }}>
              "{rewardReviewModal.proposal?.reason}"
            </p>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {rewardReviewModal.action === 'approve' ? 'Ý kiến phê duyệt (tùy chọn)' : 'Lý do từ chối *'}
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder={rewardReviewModal.action === 'approve' ? 'Đã rà soát và thông qua...' : 'Nhập lý do không chấp thuận...'}
              value={rewardReviewModal.note}
              onChange={(e) => setRewardReviewModal(prev => ({ ...prev, note: e.target.value }))}
              required={rewardReviewModal.action === 'reject'}
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRewardReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className={rewardReviewModal.action === 'approve' ? "btn btn-primary" : "btn btn-danger"}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              {submitting ? 'Đang lưu...' : (rewardReviewModal.action === 'approve' ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối')}
            </button>
          </div>
        </form>
      </Modal>

      {/* 8. Modal: Create Recruitment Proposal (UC-26) */}
      <Modal
        isOpen={showRecruitmentModal}
        onClose={() => !submitting && setShowRecruitmentModal(false)}
        title="Lập Đề xuất Tuyển dụng Nhân sự"
        maxWidth="540px"
      >
        <form onSubmit={handleCreateRecruitment}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Vị trí / Chức danh cần tuyển <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="text"
                placeholder="VD: Senior React Developer"
                value={recruitmentForm.positionTitle}
                onChange={(e) => setRecruitmentForm(prev => ({ ...prev, positionTitle: e.target.value }))}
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
                value={recruitmentForm.department}
                onChange={(e) => setRecruitmentForm(prev => ({ ...prev, department: e.target.value }))}
                required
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
                value={recruitmentForm.quantity}
                onChange={(e) => setRecruitmentForm(prev => ({ ...prev, quantity: Number(e.target.value) }))}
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
                placeholder="VD: 15000000"
                value={recruitmentForm.expectedSalary}
                onChange={(e) => setRecruitmentForm(prev => ({ ...prev, expectedSalary: Number(e.target.value) }))}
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
                value={recruitmentForm.reason}
                onChange={(e) => setRecruitmentForm(prev => ({ ...prev, reason: e.target.value }))}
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
                value={recruitmentForm.expectedStartDate}
                onChange={(e) => setRecruitmentForm(prev => ({ ...prev, expectedStartDate: e.target.value }))}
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
              placeholder="Yêu cầu kinh nghiệm, bằng cấp, kỹ năng lập trình hoặc ngoại ngữ..."
              value={recruitmentForm.requirements}
              onChange={(e) => setRecruitmentForm(prev => ({ ...prev, requirements: e.target.value }))}
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowRecruitmentModal(false)}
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

      {/* 9. Modal: Review Recruitment Proposal (UC-27) */}
      <Modal
        isOpen={recruitmentReviewModal.isOpen}
        onClose={() => !submitting && setRecruitmentReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
        title={recruitmentReviewModal.action === 'approve' ? 'Phê duyệt Đề xuất Tuyển dụng' : 'Từ chối Đề xuất Tuyển dụng'}
        maxWidth="460px"
      >
        <form onSubmit={handleReviewRecruitment}>
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Vị trí tuyển: <strong>{recruitmentReviewModal.proposal?.positionTitle}</strong>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Phòng ban: {recruitmentReviewModal.proposal?.department?.name} • Số lượng: <strong>{recruitmentReviewModal.proposal?.quantity}</strong>
            </div>
            {recruitmentReviewModal.proposal?.requirements && (
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '8px', borderRadius: '4px', margin: 0 }}>
                Yêu cầu: {recruitmentReviewModal.proposal?.requirements}
              </p>
            )}
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              {recruitmentReviewModal.action === 'approve' ? 'Ý kiến phê duyệt / Kế hoạch đăng tin' : 'Lý do từ chối tuyển dụng *'}
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder={recruitmentReviewModal.action === 'approve' ? 'Đã duyệt định biên, chuyển sang bộ phận tuyển dụng...' : 'Nhập lý do không thông qua đề xuất...'}
              value={recruitmentReviewModal.note}
              onChange={(e) => setRecruitmentReviewModal(prev => ({ ...prev, note: e.target.value }))}
              required={recruitmentReviewModal.action === 'reject'}
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRecruitmentReviewModal({ isOpen: false, proposal: null, action: 'approve', note: '' })}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className={recruitmentReviewModal.action === 'approve' ? "btn btn-primary" : "btn btn-danger"}
              disabled={submitting}
              style={{ fontSize: '12px' }}
            >
              {submitting ? 'Đang lưu...' : (recruitmentReviewModal.action === 'approve' ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog for Delete Employee */}
      <ConfirmationDialog
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, employee: null })}
        onConfirm={executeDeleteEmployee}
        title="Xác nhận xóa tài khoản nhân viên"
        message={`Bạn có chắc chắn muốn xóa hồ sơ của nhân viên "${deleteConfirm.employee?.name}" (${deleteConfirm.employee?.email})? Thao tác này không thể hoàn tác.`}
        confirmText="Xóa nhân viên"
        confirmTone="danger"
      />

      {/* Confirmation Dialog for Reset Face ID */}
      <ConfirmationDialog
        isOpen={deleteFaceConfirm.isOpen}
        onClose={() => setDeleteFaceConfirm({ isOpen: false, employee: null })}
        onConfirm={executeDeleteFaceData}
        title="Xác nhận xóa dữ liệu khuôn mặt"
        message={`Xóa dữ liệu vector khuôn mặt của "${deleteFaceConfirm.employee?.name}"? Nhân viên sẽ cần đăng ký lại Face ID để chấm công.`}
        confirmText="Xóa Face ID"
        confirmTone="warning"
      />
    </div>
  );
};

export default EmployeeManagement;
