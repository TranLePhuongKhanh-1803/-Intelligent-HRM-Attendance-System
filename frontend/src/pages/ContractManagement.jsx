import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  LuFileText, 
  LuPlus, 
  LuSearch, 
  LuFilter, 
  LuTriangleAlert, 
  LuCheck, 
  LuClock, 
  LuCalendar, 
  LuDollarSign, 
  LuEye, 
  LuRefreshCw, 
  LuFilePlus2, 
  LuTrash2, 
  LuDownload, 
  LuX,
  LuBuilding2,
  LuUser,
  LuShieldAlert
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';

const CONTRACT_TYPES = [
  { value: 'Probation', label: 'Thử việc' },
  { value: '1 Year', label: 'Xác định thời hạn (1 năm)' },
  { value: 'Definite_1Y', label: 'Xác định thời hạn (1 năm)' },
  { value: '3 Years', label: 'Xác định thời hạn (3 năm)' },
  { value: 'Definite_3Y', label: 'Xác định thời hạn (3 năm)' },
  { value: 'Indefinite', label: 'Không xác định thời hạn' },
  { value: 'Freelance', label: 'Khoán việc / CTV' },
];

const CREATE_CONTRACT_TYPE_OPTIONS = [
  { value: 'Probation', label: 'Thử việc' },
  { value: '1 Year', label: 'Xác định thời hạn (1 năm)' },
  { value: '3 Years', label: 'Xác định thời hạn (3 năm)' },
  { value: 'Indefinite', label: 'Không xác định thời hạn' },
  { value: 'Freelance', label: 'Khoán việc / CTV' },
];

const STATUS_VN_MAP = {
  Active: { label: 'Đang hiệu lực', bg: 'rgba(16, 185, 129, 0.14)', color: '#059669', border: 'rgba(16, 185, 129, 0.3)' },
  Expired: { label: 'Hết hạn', bg: 'rgba(239, 68, 68, 0.14)', color: '#dc2626', border: 'rgba(239, 68, 68, 0.3)' },
  Renewed: { label: 'Đã tái ký', bg: 'rgba(14, 165, 233, 0.14)', color: '#0284c7', border: 'rgba(14, 165, 233, 0.3)' },
  Terminated: { label: 'Chấm dứt', bg: 'rgba(100, 116, 139, 0.14)', color: '#475569', border: 'rgba(100, 116, 139, 0.3)' },
};

const formatDateVN = (dateVal) => {
  if (!dateVal) return 'Chưa xác định';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'Chưa xác định';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const ContractManagement = () => {
  const { user } = useAuth();
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isHR = user?.role === 'admin' || user?.permissions?.includes('manage_hr') || (user?.role === 'manager' && (deptName === 'HR' || deptName?.toLowerCase()?.includes('hr') || deptName?.toLowerCase()?.includes('nhân sự') || deptName?.toLowerCase()?.includes('human resource')));

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'expiring'
  const [contracts, setContracts] = useState([]);
  const [expiringContracts, setExpiringContracts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showAppendixModal, setShowAppendixModal] = useState(false);
  const [selectedContract, setSelectedContract] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    if (tab === 'expiring') {
      setActiveTab('expiring');
    } else {
      setActiveTab('all');
    }
  }, [location.search]);

  // Form states
  const [createForm, setCreateForm] = useState({
    user: '',
    contractNumber: '',
    contractType: '1 Year',
    signDate: new Date().toISOString().split('T')[0],
    startDate: '',
    endDate: '',
    basicSalary: '',
    allowance: 0,
    jobTitle: '',
    workLocation: 'Trụ sở chính',
    signerName: 'Đại diện công ty',
    paymentMethod: 'Chuyển khoản',
    note: ''
  });

  const [renewForm, setRenewForm] = useState({
    contractNumber: '',
    contractType: '1 Year',
    signDate: new Date().toISOString().split('T')[0],
    startDate: '',
    endDate: '',
    basicSalary: '',
    allowance: 0,
    jobTitle: '',
    workLocation: 'Trụ sở chính',
    signerName: 'Đại diện công ty',
    paymentMethod: 'Chuyển khoản',
    note: ''
  });

  const [appendixForm, setAppendixForm] = useState({
    appendixNumber: '',
    signDate: new Date().toISOString().split('T')[0],
    effectiveDate: '',
    adjustmentType: 'Salary',
    content: '',
    newBasicSalary: '',
    newAllowance: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isHR) {
      fetchData();
    }
  }, [isHR, filterType, filterStatus]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [contractsRes, expiringRes, employeesRes] = await Promise.all([
        api.get('/contracts', {
          params: {
            contractType: filterType !== 'all' ? filterType : undefined,
            status: filterStatus !== 'all' ? filterStatus : undefined,
          }
        }),
        api.get('/contracts/expiring?days=30'),
        api.get('/employees')
      ]);

      setContracts(contractsRes.data || []);
      setExpiringContracts(expiringRes.data || []);
      setEmployees(employeesRes.data?.employees || employeesRes.data || []);
    } catch (err) {
      console.error('Error fetching contracts data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Create contract
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!createForm.user || !createForm.startDate || !createForm.basicSalary) {
      setFormError('Vui lòng điền các trường bắt buộc (Nhân viên, Ngày bắt đầu, Mức lương)');
      return;
    }

    try {
      setSubmitting(true);
      await api.post('/contracts', createForm);
      setShowCreateModal(false);
      setCreateForm({
        user: '',
        contractNumber: '',
        contractType: '1 Year',
        signDate: new Date().toISOString().split('T')[0],
        startDate: '',
        endDate: '',
        basicSalary: '',
        allowance: 0,
        jobTitle: '',
        workLocation: 'Trụ sở chính',
        signerName: 'Đại diện công ty',
        paymentMethod: 'Chuyển khoản',
        note: ''
      });
      await fetchData();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi tạo hợp đồng');
    } finally {
      setSubmitting(false);
    }
  };

  // Open renew modal
  const handleOpenRenew = (contract) => {
    setSelectedContract(contract);
    const oldEnd = contract.endDate ? new Date(contract.endDate) : new Date();
    const nextStart = new Date(oldEnd);
    nextStart.setDate(nextStart.getDate() + 1);

    const yearStr = nextStart.getFullYear();
    const nextEnd = new Date(nextStart);
    nextEnd.setFullYear(nextEnd.getFullYear() + 1);

    const yearPrefix = `HDLD-${yearStr}-`;
    let maxSeq = 0;
    contracts.forEach((c) => {
      if (c.contractNumber && c.contractNumber.startsWith(yearPrefix)) {
        const seq = parseInt(c.contractNumber.slice(yearPrefix.length), 10);
        if (!Number.isNaN(seq) && seq < 1000 && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    });
    const nextSequentialNumber = `${yearPrefix}${String(maxSeq + 1).padStart(4, '0')}`;

    setRenewForm({
      contractNumber: nextSequentialNumber,
      contractType: contract.contractType === 'Probation' ? '1 Year' : (contract.contractType === '1 Year' ? '3 Years' : 'Indefinite'),
      signDate: nextStart.toISOString().split('T')[0],
      startDate: nextStart.toISOString().split('T')[0],
      endDate: contract.contractType === '3 Years' ? '' : nextEnd.toISOString().split('T')[0],
      basicSalary: contract.basicSalary || '',
      allowance: contract.allowance || 0,
      jobTitle: contract.jobTitle || (contract.user?.position?.name || ''),
      workLocation: contract.workLocation || 'Trụ sở chính',
      signerName: contract.signerName || 'Đại diện công ty',
      paymentMethod: contract.paymentMethod || 'Chuyển khoản',
      note: `Gia hạn từ hợp đồng ${contract.contractNumber || contract._id}`
    });
    setFormError('');
    setShowRenewModal(true);
  };

  // Submit renew
  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      setSubmitting(true);
      await api.post(`/contracts/${selectedContract._id}/renew`, renewForm);
      setShowRenewModal(false);
      setShowDetailModal(false);
      await fetchData();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi gia hạn hợp đồng');
    } finally {
      setSubmitting(false);
    }
  };

  // Open appendix modal
  const handleOpenAppendix = (contract) => {
    setSelectedContract(contract);
    const count = (contract.appendices?.length || 0) + 1;
    setAppendixForm({
      appendixNumber: `PL-${contract.contractNumber || 'HD'}-0${count}`,
      signDate: new Date().toISOString().split('T')[0],
      effectiveDate: new Date().toISOString().split('T')[0],
      adjustmentType: 'Salary',
      content: '',
      newBasicSalary: contract.basicSalary || '',
      newAllowance: contract.allowance || 0,
    });
    setFormError('');
    setShowAppendixModal(true);
  };

  // Submit appendix
  const handleAppendixSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      setSubmitting(true);
      await api.post(`/contracts/${selectedContract._id}/appendices`, appendixForm);
      setShowAppendixModal(false);
      await fetchData();
      if (selectedContract) {
        const updated = await api.get(`/contracts/${selectedContract._id}`);
        setSelectedContract(updated.data);
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Có lỗi xảy ra khi thêm phụ lục');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete contract
  const handleDeleteContract = async (id, contractNumber) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa hợp đồng "${contractNumber}"? Hành động này không thể hoàn tác.`)) {
      return;
    }
    try {
      await api.delete(`/contracts/${id}`);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi xóa hợp đồng');
    }
  };

  // Open detail modal
  const handleOpenDetail = (contract) => {
    setSelectedContract(contract);
    setShowDetailModal(true);
  };

  // Build chronological history for contract detail modal
  const buildContractHistory = (contract) => {
    if (!contract) return [];
    const items = [];
    if (Array.isArray(contract.history) && contract.history.length > 0) {
      contract.history.forEach((h) => {
        items.push({
          date: h.date || contract.signDate || contract.startDate,
          action: h.action || 'Tạo hợp đồng lao động',
        });
      });
    } else {
      items.push({
        date: contract.signDate || contract.startDate || contract.createdAt,
        action: contract.parentContract
          ? `Tạo hợp đồng lao động (Tái ký từ ${contract.parentContract.contractNumber || 'HĐ trước'})`
          : 'Tạo hợp đồng lao động',
      });
      if (Array.isArray(contract.appendices)) {
        contract.appendices.forEach((app) => {
          items.push({
            date: app.signDate || app.effectiveDate || app.createdAt,
            action: `Lập phụ lục hợp đồng ${app.appendixNumber}: ${app.content}`,
          });
        });
      }
    }
    return items;
  };

  // Export / Print official Labor Contract PDF
  const handleDownloadContractPDF = (contract) => {
    if (!contract) return;
    if (contract.documentUrl && contract.documentUrl.startsWith('http')) {
      window.open(contract.documentUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    const contractNo = contract.contractNumber || 'HDLD-2026';
    const empName = contract.user?.name || 'Người lao động';
    const empCode = contract.user?.employeeCode || 'NV260001';
    const deptNameStr = contract.user?.department?.name || (typeof contract.user?.department === 'string' ? contract.user.department : 'Chưa phân bổ');
    const jobTitleStr = contract.jobTitle || contract.user?.position?.name || (typeof contract.user?.position === 'string' ? contract.user.position : `Nhân viên ${deptNameStr}`);
    const typeLabel = CONTRACT_TYPES.find((t) => t.value === contract.contractType)?.label || contract.contractType;
    const signDateStr = formatDateVN(contract.signDate || contract.startDate);
    const startDateStr = formatDateVN(contract.startDate);
    const endDateStr = contract.endDate ? formatDateVN(contract.endDate) : 'Vô thời hạn';
    const signerStr = contract.signerName || 'Đại diện công ty';
    const basicSalaryStr = `${(contract.basicSalary || 0).toLocaleString('vi-VN')} đ`;
    const allowanceStr = `${(contract.allowance || 0).toLocaleString('vi-VN')} đ`;
    const paymentMethodStr = contract.paymentMethod || 'Chuyển khoản';
    const locationStr = contract.workLocation || 'Trụ sở chính';
    const historyList = buildContractHistory(contract);

    const printWindow = window.open('', '_blank', 'width=860,height=920');
    if (!printWindow) {
      alert('Vui lòng cho phép mở cửa sổ bật lên để tải/in file PDF hợp đồng.');
      return;
    }

    const appendicesHtml =
      contract.appendices && contract.appendices.length > 0
        ? contract.appendices
            .map(
              (app, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${app.appendixNumber}</strong></td>
            <td>${formatDateVN(app.signDate)}</td>
            <td>${formatDateVN(app.effectiveDate)}</td>
            <td>${app.content}</td>
          </tr>`
            )
            .join('')
        : `<tr><td colspan="5" style="text-align:center;color:#64748b;">Chưa có phụ lục hợp đồng</td></tr>`;

    printWindow.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${contractNo}.pdf - Hợp đồng lao động</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, serif;
      color: #0f172a;
      margin: 0;
      padding: 36px 48px;
      line-height: 1.6;
      font-size: 14px;
    }
    .national-header {
      text-align: center;
      margin-bottom: 24px;
    }
    .national-header h3 {
      margin: 0;
      font-size: 15px;
      text-transform: uppercase;
    }
    .national-header p {
      margin: 4px 0 0;
      font-weight: bold;
      font-size: 14px;
      text-decoration: underline;
    }
    .doc-title {
      text-align: center;
      margin: 24px 0 18px;
    }
    .doc-title h1 {
      margin: 0;
      font-size: 20px;
      text-transform: uppercase;
    }
    .doc-title div {
      margin-top: 4px;
      font-size: 13px;
      color: #334155;
    }
    h4 {
      margin: 18px 0 8px;
      font-size: 15px;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 8px 12px;
      text-align: left;
      font-size: 13.5px;
    }
    th {
      background: #f8fafc;
      font-weight: bold;
      width: 36%;
    }
    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      margin-top: 36px;
      text-align: center;
    }
    .sign-box strong {
      display: block;
      text-transform: uppercase;
      margin-bottom: 64px;
    }
    @media print {
      body { padding: 15px 25px; }
    }
  </style>
</head>
<body>
  <div class="national-header">
    <h3>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</h3>
    <p>Độc lập - Tự do - Hạnh phúc</p>
  </div>

  <div class="doc-title">
    <h1>HỢP ĐỒNG LAO ĐỘNG</h1>
    <div>Số hợp đồng: <strong>${contractNo}</strong> &bull; Ngày ký: <strong>${signDateStr}</strong></div>
  </div>

  <h4>1. Thông tin người lao động</h4>
  <table>
    <tr><th>Họ và tên</th><td><strong>${empName}</strong></td></tr>
    <tr><th>Mã nhân viên</th><td>${empCode}</td></tr>
    <tr><th>Phòng ban</th><td>${deptNameStr}</td></tr>
    <tr><th>Chức danh</th><td>${jobTitleStr}</td></tr>
  </table>

  <h4>2. Thông tin hợp đồng</h4>
  <table>
    <tr><th>Loại hợp đồng</th><td>${typeLabel}</td></tr>
    <tr><th>Ngày ký</th><td>${signDateStr}</td></tr>
    <tr><th>Ngày bắt đầu</th><td>${startDateStr}</td></tr>
    <tr><th>Ngày kết thúc</th><td>${endDateStr}</td></tr>
    <tr><th>Địa điểm làm việc</th><td>${locationStr}</td></tr>
    <tr><th>Người ký</th><td>${signerStr}</td></tr>
  </table>

  <h4>3. Thông tin tiền lương</h4>
  <table>
    <tr><th>Lương cơ bản</th><td><strong>${basicSalaryStr}</strong></td></tr>
    <tr><th>Phụ cấp cố định</th><td>${allowanceStr}</td></tr>
    <tr><th>Hình thức trả lương</th><td>${paymentMethodStr}</td></tr>
  </table>

  <h4>4. Phụ lục hợp đồng (${contract.appendices?.length || 0})</h4>
  <table>
    <thead>
      <tr>
        <th style="width:8%">STT</th>
        <th style="width:22%">Số phụ lục</th>
        <th style="width:16%">Ngày ký</th>
        <th style="width:16%">Hiệu lực</th>
        <th style="width:38%">Nội dung điều chỉnh</th>
      </tr>
    </thead>
    <tbody>
      ${appendicesHtml}
    </tbody>
  </table>

  <h4>5. Lịch sử thay đổi</h4>
  <ul>
    ${historyList.map((h) => `<li>${formatDateVN(h.date)} &middot; ${h.action}</li>`).join('')}
  </ul>

  <div class="sign-grid">
    <div class="sign-box">
      <strong>NGƯỜI LAO ĐỘNG</strong>
      <div>${empName}</div>
    </div>
    <div class="sign-box">
      <strong>NGƯỜI SỬ DỤNG LAO ĐỘNG</strong>
      <div>${signerStr}</div>
    </div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
    printWindow.document.close();
  };

  // Filtered contracts
  const filteredContracts = useMemo(() => {
    return contracts.filter(c => {
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      const num = c.contractNumber?.toLowerCase() || '';
      const name = c.user?.name?.toLowerCase() || '';
      const code = c.user?.employeeCode?.toLowerCase() || '';
      const dept = c.user?.department?.name?.toLowerCase() || '';
      return num.includes(q) || name.includes(q) || code.includes(q) || dept.includes(q);
    });
  }, [contracts, searchTerm]);

  // Operational metrics
  const activeCount = useMemo(() => contracts.filter(c => c.status === 'Active').length, [contracts]);
  const expiredCount = useMemo(() => contracts.filter(c => c.status === 'Expired').length, [contracts]);
  const renewedCount = useMemo(() => contracts.filter(c => c.status === 'Renewed').length, [contracts]);
  const expiringCount = expiringContracts.length;

  // Columns for All Contracts
  const contractColumns = [
    {
      header: 'Mã HĐ & Nhân sự',
      key: 'user',
      render: (row) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '13px', color: 'var(--brand-primary)' }}>
              {row.contractNumber || 'HĐ-N/A'}
            </span>
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
            {row.user?.name || 'Chưa gán'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {row.user?.employeeCode || 'NV-000'} • {row.user?.department?.name || 'Phòng ban'}
          </div>
        </div>
      )
    },
    {
      header: 'Loại hợp đồng',
      key: 'contractType',
      render: (row) => {
        const typeInfo = CONTRACT_TYPES.find(t => t.value === row.contractType);
        return (
          <span 
            style={{ 
              fontSize: '12px', 
              fontWeight: 500, 
              color: 'var(--text-secondary)',
              background: 'var(--bg-elevated)',
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {typeInfo?.label || row.contractType}
          </span>
        );
      }
    },
    {
      header: 'Thời hạn hiệu lực',
      key: 'dates',
      render: (row) => (
        <div style={{ fontSize: '12px' }}>
          <div style={{ color: 'var(--text-secondary)' }}>
            Từ: <strong style={{ color: 'var(--text-primary)' }}>{new Date(row.startDate).toLocaleDateString('vi-VN')}</strong>
          </div>
          <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>
            Đến: {row.endDate ? <strong style={{ color: 'var(--text-primary)' }}>{new Date(row.endDate).toLocaleDateString('vi-VN')}</strong> : 'Vô thời hạn'}
          </div>
        </div>
      )
    },
    {
      header: 'Lương & Phụ cấp',
      key: 'salary',
      render: (row) => (
        <div style={{ fontSize: '12px' }}>
          <div style={{ fontWeight: 700, color: '#4ade80', fontVariantNumeric: 'tabular-nums' }}>
            {(row.basicSalary || 0).toLocaleString('vi-VN')} đ
          </div>
          {row.allowance > 0 && (
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Phụ cấp: {row.allowance.toLocaleString('vi-VN')} đ
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Phụ lục',
      key: 'appendices',
      render: (row) => (
        <div>
          {row.appendices && row.appendices.length > 0 ? (
            <span 
              style={{ 
                fontSize: '11px', 
                fontWeight: 600, 
                color: '#818cf8', 
                background: 'rgba(99, 102, 241, 0.12)', 
                border: '1px solid rgba(99, 102, 241, 0.25)',
                padding: '2px 8px',
                borderRadius: '4px'
              }}
            >
              {row.appendices.length} phụ lục
            </span>
          ) : (
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>-</span>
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
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleOpenDetail(row)}
            title="Xem chi tiết & Phụ lục HĐLĐ"
            style={{ padding: '4px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <LuEye size={13} />
            <span>Chi tiết</span>
          </button>

          {row.status === 'Active' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleOpenAppendix(row)}
                title="Lập Phụ lục HĐLĐ"
                style={{ padding: '4px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <LuFilePlus2 size={13} style={{ color: '#818cf8' }} />
                <span>Phụ lục</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleOpenRenew(row)}
                title="Gia hạn / Tái ký HĐLĐ"
                style={{ padding: '4px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <LuRefreshCw size={13} style={{ color: '#38bdf8' }} />
                <span>Tái ký</span>
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleDeleteContract(row._id, row.contractNumber)}
            title="Xóa hợp đồng"
            style={{ padding: '4px 6px', fontSize: '11px', height: '28px', color: 'var(--status-danger-text)' }}
          >
            <LuTrash2 size={13} />
          </button>
        </div>
      )
    }
  ];

  // Columns for Expiring Contracts
  const expiringColumns = [
    {
      header: 'Mức độ cảnh báo',
      key: 'urgency',
      render: (row) => {
        const isEmergency = row.daysRemaining <= 7;
        return (
          <span 
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: '4px',
              background: isEmergency ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)',
              color: isEmergency ? '#f87171' : '#fbbf24',
              border: isEmergency ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <LuTriangleAlert size={12} />
            {isEmergency ? 'Khẩn cấp (≤ 7 ngày)' : 'Cảnh báo (≤ 30 ngày)'}
          </span>
        );
      }
    },
    {
      header: 'Mã HĐ & Nhân sự',
      key: 'user',
      render: (row) => (
        <div>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '13px', color: 'var(--brand-primary)' }}>
            {row.contractNumber}
          </span>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
            {row.user?.name}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {row.user?.department?.name || 'Phòng ban'} • {row.user?.phone || 'Chưa có SĐT'}
          </div>
        </div>
      )
    },
    {
      header: 'Loại hợp đồng',
      key: 'contractType',
      render: (row) => CONTRACT_TYPES.find(t => t.value === row.contractType)?.label || row.contractType
    },
    {
      header: 'Ngày hết hạn',
      key: 'endDate',
      render: (row) => (
        <span style={{ fontWeight: 600, color: '#f87171', fontSize: '13px' }}>
          {new Date(row.endDate).toLocaleDateString('vi-VN')}
        </span>
      )
    },
    {
      header: 'Thời gian còn lại',
      key: 'daysRemaining',
      render: (row) => (
        <span style={{ fontSize: '14px', fontWeight: 700, color: row.daysRemaining <= 7 ? '#f87171' : '#f59e0b', fontVariantNumeric: 'tabular-nums' }}>
          {row.daysRemaining} ngày
        </span>
      )
    },
    {
      header: 'Hành động',
      key: 'action',
      render: (row) => (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => handleOpenRenew(row)}
          style={{ padding: '4px 10px', fontSize: '12px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
        >
          <LuRefreshCw size={13} />
          <span>Gia hạn / Tái ký</span>
        </button>
      )
    }
  ];

  // Filter Toolbar for All Contracts
  const filterToolbar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', width: '100%' }}>
      <div style={{ position: 'relative', minWidth: '285px', flex: '0 1 320px' }}>
        <LuSearch style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={15} />
        <input
          type="text"
          className="form-input"
          placeholder="Tìm mã HĐ, tên nhân sự, phòng ban..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ padding: '0 12px 0 34px', fontSize: '13px', height: '36px', lineHeight: '34px' }}
        />
      </div>

      <select
        className="form-select"
        value={filterType}
        onChange={(e) => setFilterType(e.target.value)}
        style={{ width: 'auto', minWidth: '185px', fontSize: '13px', height: '36px', padding: '0 28px 0 12px', lineHeight: '34px' }}
      >
        <option value="all">Tất cả loại HĐ</option>
        {CREATE_CONTRACT_TYPE_OPTIONS.map(t => (
          <option key={t.value} value={t.value}>{t.label}</option>
        ))}
      </select>

      <select
        className="form-select"
        value={filterStatus}
        onChange={(e) => setFilterStatus(e.target.value)}
        style={{ width: 'auto', minWidth: '185px', fontSize: '13px', height: '36px', padding: '0 28px 0 12px', lineHeight: '34px' }}
      >
        <option value="all">Tất cả trạng thái</option>
        <option value="Active">Đang hiệu lực</option>
        <option value="Expired">Hết hạn</option>
        <option value="Renewed">Đã tái ký</option>
        <option value="Terminated">Chấm dứt</option>
      </select>

      {(searchTerm || filterType !== 'all' || filterStatus !== 'all') && (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setSearchTerm('');
            setFilterType('all');
            setFilterStatus('all');
          }}
          style={{ height: '36px', fontSize: '13px', padding: '0 14px' }}
        >
          Đặt lại
        </button>
      )}
    </div>
  );

  // Permission Guard: Only HR Manager & Admin
  if (!isHR) {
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
            Chức năng <strong>Quản lý Hợp đồng Lao động</strong> chỉ dành riêng cho <strong>Trưởng phòng Nhân sự (HR Manager)</strong> và Ban Quản trị cấp cao. Các Trưởng phòng chuyên môn khác không có thẩm quyền truy cập thông tin bảo mật này.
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
    <div className="page-container" style={{ padding: '20px 24px', width: '100%', maxWidth: '1440px', margin: '0 auto' }}>
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
          <div>
            <div className="saas-hero-badge">
              <LuFileText size={12} />
              <span>Hồ Sơ Pháp Lý & Hợp Đồng Lao Động</span>
            </div>
            <h1 className="saas-hero-title">
              Quản lý Hợp đồng Lao động (Labor Contracts)
            </h1>
            <p className="saas-hero-subtitle">
              Tra cứu hồ sơ pháp lý, theo dõi thời hạn hợp đồng, lập phụ lục và thực hiện quy trình tái ký HĐLĐ minh bạch.
            </p>
          </div>

          <button 
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
          >
            <LuPlus size={15} />
            <span>Tạo Hợp đồng mới</span>
          </button>
        </div>
      </div>

      {/* 2. Unified SaaS Metric Grid */}
      <div className="saas-metric-grid">
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Tổng số HĐLĐ</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
              <LuFileText size={16} />
            </div>
          </div>
          <div className="saas-metric-value">
            {contracts.length} <span className="saas-metric-unit">hợp đồng</span>
          </div>
          <div className="saas-metric-sub">Toàn bộ hồ sơ lao động</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Đang hiệu lực</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <LuCheck size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#059669' }}>
            {activeCount} <span className="saas-metric-unit">hợp đồng</span>
          </div>
          <div className="saas-metric-sub">Hợp đồng ACTIVE đang áp dụng</div>
        </div>

        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-label">Đã gia hạn / Tái ký</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(14, 165, 233, 0.1)', color: '#0ea5e9' }}>
              <LuRefreshCw size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#0ea5e9' }}>
            {renewedCount} <span className="saas-metric-unit">hợp đồng</span>
          </div>
          <div className="saas-metric-sub">Chuyển tiếp sang HĐ mới</div>
        </div>

        <div 
          className="saas-metric-card"
          onClick={() => setActiveTab(activeTab === 'expiring' ? 'all' : 'expiring')}
          style={{ 
            cursor: 'pointer',
            borderColor: expiringCount > 0 ? 'rgba(245, 158, 11, 0.35)' : undefined,
            background: expiringCount > 0 ? 'rgba(245, 158, 11, 0.03)' : undefined
          }}
        >
          <div className="saas-metric-header">
            <span className="saas-metric-label" style={{ color: expiringCount > 0 ? '#d97706' : undefined }}>
              Sắp hết hạn (&lt; 30 ngày)
            </span>
            <div className="saas-metric-icon" style={{ background: expiringCount > 0 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(100, 116, 139, 0.1)', color: expiringCount > 0 ? '#d97706' : '#64748b' }}>
              <LuTriangleAlert size={16} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: expiringCount > 0 ? '#d97706' : undefined }}>
            {expiringCount} <span className="saas-metric-unit">hợp đồng</span>
          </div>
          <div className="saas-metric-sub" style={{ color: expiringCount > 0 ? '#d97706' : undefined }}>
            {expiringCount > 0 ? 'Nhấn để lọc xem danh sách' : 'Không có rủi ro pháp lý'}
          </div>
        </div>
      </div>

      {/* 3. SaaS Pill Tabs */}
      <div className="saas-pill-tabs" style={{ marginBottom: '16px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`saas-pill-tab ${activeTab === 'all' ? 'active' : ''}`}
        >
          <LuFileText size={14} />
          <span>Tất cả Hợp đồng</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: activeTab === 'all' ? '#4f46e5' : 'var(--bg-glass-hover)', 
            color: activeTab === 'all' ? '#fff' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {contracts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('expiring')}
          className={`saas-pill-tab ${activeTab === 'expiring' ? 'active' : ''}`}
        >
          <LuTriangleAlert size={14} style={{ color: expiringCount > 0 ? '#d97706' : undefined }} />
          <span>Cảnh báo sắp hết hạn</span>
          <span style={{ 
            fontSize: '11px', 
            padding: '1px 8px', 
            borderRadius: '10px', 
            background: expiringCount > 0 ? '#f59e0b' : 'var(--bg-glass-hover)', 
            color: expiringCount > 0 ? '#000' : 'var(--text-secondary)',
            fontWeight: 700 
          }}>
            {expiringCount}
          </span>
        </button>
      </div>

      {/* 4. SaaS Table Card */}
      <div className="saas-card">
        {activeTab === 'all' ? (
          <>
            <div className="saas-card-header">
              <div>
                <h3 className="saas-card-title">Hồ Sơ Hợp Đồng Lao Động Toàn Doanh Nghiệp</h3>
                <p className="saas-card-subtitle">
                  Quản lý chi tiết mã hợp đồng, loại hình thử việc/xác định/vô thời hạn, định mức lương và phụ lục
                </p>
              </div>
            </div>
            <DataTable 
              columns={contractColumns}
              data={filteredContracts}
              loading={loading}
              filters={filterToolbar}
              emptyTitle="Chưa có hợp đồng nào"
              emptyDescription="Trưởng phòng Nhân sự có thể tạo hợp đồng mới bằng nút phía trên."
            />
          </>
        ) : (
          <div>
            {/* Warning Banner */}
            <div 
              style={{ 
                background: 'rgba(245, 158, 11, 0.08)', 
                border: '1px solid rgba(245, 158, 11, 0.25)', 
                borderRadius: '8px', 
                padding: '12px 16px', 
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px'
              }}
            >
              <LuTriangleAlert size={18} style={{ color: '#d97706', marginTop: '2px', flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#d97706' }}>
                  Quy trình theo dõi & Xử lý HĐLĐ sắp hết hạn
                </div>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Hệ thống tự động quét và cảnh báo các HĐLĐ còn dưới 30 ngày hiệu lực. Trưởng phòng Nhân sự cần xem xét tiến hành 
                  tái ký / gia hạn hoặc thực hiện thủ tục thanh lý, bàn giao hợp đồng theo quy định.
                </p>
              </div>
            </div>

            <DataTable 
              columns={expiringColumns}
              data={expiringContracts}
              loading={loading}
              emptyTitle="Không có hợp đồng nào sắp hết hạn"
              emptyDescription="Tất cả hợp đồng lao động đang ở thời hạn an toàn trên 30 ngày."
            />
          </div>
        )}
      </div>


      {/* 5. Modal: Create Contract */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => !submitting && setShowCreateModal(false)}
        title="Khởi tạo Hợp đồng lao động mới"
        maxWidth="600px"
      >
        <form onSubmit={handleCreateSubmit}>
          {formError && (
            <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#f87171', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {formError}
            </div>
          )}

          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Nhân viên áp dụng <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <select
              className="form-select"
              value={createForm.user}
              onChange={(e) => {
                const empId = e.target.value;
                const found = employees.find((emp) => emp._id === empId);
                setCreateForm((prev) => ({
                  ...prev,
                  user: empId,
                  jobTitle: prev.jobTitle || found?.position?.name || (found?.department?.name ? `Nhân viên ${found.department.name}` : ''),
                }));
              }}
              required
              style={{ fontSize: '12px' }}
            >
              <option value="">-- Chọn nhân viên tiếp nhận hợp đồng --</option>
              {employees.map(emp => (
                <option key={emp._id} value={emp._id}>
                  {emp.name} ({emp.employeeCode || 'NV'} • {emp.department?.name || 'Phòng ban'})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mã Hợp đồng (để trống tự sinh)
              </label>
              <input
                className="form-input"
                type="text"
                placeholder="VD: HDLD-2026-3182"
                value={createForm.contractNumber}
                onChange={(e) => setCreateForm(prev => ({ ...prev, contractNumber: e.target.value }))}
                style={{ fontSize: '12px', fontFamily: 'monospace' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại Hợp đồng <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <select
                className="form-select"
                value={createForm.contractType}
                onChange={(e) => setCreateForm(prev => ({ ...prev, contractType: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                {CREATE_CONTRACT_TYPE_OPTIONS.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày ký
              </label>
              <input
                className="form-input"
                type="date"
                value={createForm.signDate}
                onChange={(e) => setCreateForm(prev => ({ ...prev, signDate: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày bắt đầu <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="date"
                value={createForm.startDate}
                onChange={(e) => setCreateForm(prev => ({ ...prev, startDate: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày kết thúc
              </label>
              <input
                className="form-input"
                type="date"
                value={createForm.endDate}
                onChange={(e) => setCreateForm(prev => ({ ...prev, endDate: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Lương cơ bản (VNĐ) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="1000"
                placeholder="VD: 20000000"
                value={createForm.basicSalary}
                onChange={(e) => setCreateForm(prev => ({ ...prev, basicSalary: Number(e.target.value) }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Phụ cấp cố định (VNĐ)
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="1000"
                placeholder="VD: 1500000"
                value={createForm.allowance}
                onChange={(e) => setCreateForm(prev => ({ ...prev, allowance: Number(e.target.value) }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Hình thức trả lương
              </label>
              <select
                className="form-select"
                value={createForm.paymentMethod}
                onChange={(e) => setCreateForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                <option value="Chuyển khoản">Chuyển khoản</option>
                <option value="Tiền mặt">Tiền mặt</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Chức danh công việc
              </label>
              <input
                className="form-input"
                type="text"
                placeholder="VD: Nhân viên IT"
                value={createForm.jobTitle}
                onChange={(e) => setCreateForm(prev => ({ ...prev, jobTitle: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Người ký đại diện
              </label>
              <input
                className="form-input"
                type="text"
                placeholder="VD: Đại diện công ty"
                value={createForm.signerName}
                onChange={(e) => setCreateForm(prev => ({ ...prev, signerName: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Địa điểm làm việc
              </label>
              <input
                className="form-input"
                type="text"
                value={createForm.workLocation}
                onChange={(e) => setCreateForm(prev => ({ ...prev, workLocation: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Ghi chú hợp đồng
            </label>
            <textarea
              className="form-input"
              rows="2"
              placeholder="Điều khoản bổ sung hoặc cam kết đặc biệt..."
              value={createForm.note}
              onChange={(e) => setCreateForm(prev => ({ ...prev, note: e.target.value }))}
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
              {submitting ? 'Đang lưu...' : 'Khởi tạo hợp đồng'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Modal: Detail & Appendices (6-Section Enterprise Contract View) */}
      <Modal
        isOpen={showDetailModal && !!selectedContract}
        onClose={() => setShowDetailModal(false)}
        title={`Chi tiết hợp đồng: ${selectedContract?.contractNumber || 'HĐLĐ'}`}
        maxWidth="660px"
      >
        {selectedContract && (() => {
          const statusObj = STATUS_VN_MAP[selectedContract.status] || STATUS_VN_MAP.Active;
          const deptStr = selectedContract.user?.department?.name || (typeof selectedContract.user?.department === 'string' ? selectedContract.user.department : 'Chưa phân bổ');
          const jobTitleStr = selectedContract.jobTitle || selectedContract.user?.position?.name || (deptStr !== 'Chưa phân bổ' ? `Nhân viên ${deptStr}` : 'Nhân viên');
          const contractTypeLabel = CONTRACT_TYPES.find(t => t.value === selectedContract.contractType)?.label || selectedContract.contractType;
          const historyItems = buildContractHistory(selectedContract);

          const rowStyle = {
            display: 'grid',
            gridTemplateColumns: '42% 58%',
            padding: '9px 0',
            borderBottom: '1px solid var(--border-subtle)',
            fontSize: '13px',
            alignItems: 'center',
          };
          const headerRowStyle = {
            ...rowStyle,
            padding: '6px 0 8px',
            fontWeight: 700,
            fontSize: '12px',
            color: 'var(--text-primary)',
          };
          const sectionTitleStyle = {
            fontSize: '14px',
            fontWeight: 700,
            color: 'var(--text-primary)',
            margin: '18px 0 6px',
          };

          return (
            <div>
              {/* Top Header Bar: Subtitle & Status Pill */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Thông tin hợp đồng lao động
                </span>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    padding: '3px 12px',
                    borderRadius: '999px',
                    background: statusObj.bg,
                    color: statusObj.color,
                    border: `1px solid ${statusObj.border}`,
                  }}
                >
                  {statusObj.label}
                </span>
              </div>

              {/* 1. Thông tin người lao động */}
              <div style={{ ...sectionTitleStyle, marginTop: '10px' }}>1. Thông tin người lao động</div>
              <div>
                <div style={headerRowStyle}>
                  <span>Trường</span>
                  <span>Giá trị</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Họ và tên</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{selectedContract.user?.name || 'Chưa cập nhật'}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Mã nhân viên</span>
                  <span style={{ color: 'var(--text-primary)', fontFamily: 'monospace', fontWeight: 600 }}>{selectedContract.user?.employeeCode || 'NV260001'}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Phòng ban</span>
                  <span style={{ color: 'var(--text-primary)' }}>{deptStr}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Chức danh</span>
                  <span style={{ color: 'var(--text-primary)' }}>{jobTitleStr}</span>
                </div>
              </div>

              {/* 2. Thông tin hợp đồng */}
              <div style={sectionTitleStyle}>2. Thông tin hợp đồng</div>
              <div>
                <div style={headerRowStyle}>
                  <span>Trường</span>
                  <span>Giá trị</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Loại hợp đồng</span>
                  <span style={{ color: 'var(--text-primary)' }}>{contractTypeLabel}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Ngày ký</span>
                  <span style={{ color: 'var(--text-primary)' }}>{formatDateVN(selectedContract.signDate || selectedContract.startDate)}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Ngày bắt đầu</span>
                  <span style={{ color: 'var(--text-primary)' }}>{formatDateVN(selectedContract.startDate)}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Ngày kết thúc</span>
                  <span style={{ color: 'var(--text-primary)' }}>{selectedContract.endDate ? formatDateVN(selectedContract.endDate) : 'Vô thời hạn'}</span>
                </div>
                <div style={rowStyle}>
                  <span style={{ color: 'var(--text-secondary)' }}>Người ký</span>
                  <span style={{ color: 'var(--text-primary)' }}>{selectedContract.signerName || 'Đại diện công ty'}</span>
                </div>
              </div>

              {/* 3. Thông tin tiền lương */}
              <div style={sectionTitleStyle}>3. Thông tin tiền lương</div>
              <div>
                <div style={{ ...headerRowStyle, gridTemplateColumns: '50% 50%' }}>
                  <span>Trường</span>
                  <span style={{ textAlign: 'right' }}>Giá trị</span>
                </div>
                <div style={{ ...rowStyle, gridTemplateColumns: '50% 50%' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Lương cơ bản</span>
                  <span style={{ textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {(selectedContract.basicSalary || 0).toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <div style={{ ...rowStyle, gridTemplateColumns: '50% 50%' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Phụ cấp cố định</span>
                  <span style={{ textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                    {(selectedContract.allowance || 0).toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <div style={{ ...rowStyle, gridTemplateColumns: '50% 50%' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Hình thức trả lương</span>
                  <span style={{ textAlign: 'right', color: 'var(--text-primary)' }}>
                    {selectedContract.paymentMethod || 'Chuyển khoản'}
                  </span>
                </div>
              </div>

              {/* 4. Tài liệu hợp đồng */}
              <div style={sectionTitleStyle}>4. Tài liệu hợp đồng</div>
              <div
                onClick={() => handleDownloadContractPDF(selectedContract)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  marginTop: '8px',
                }}
                title="Nhấn để tải hoặc in bản PDF hợp đồng đã ký"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '36px',
                      borderRadius: '6px',
                      background: '#ef4444',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10px',
                      fontWeight: 800,
                      letterSpacing: '0.5px',
                      flexShrink: 0,
                    }}
                  >
                    PDF
                  </div>
                  <div>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {selectedContract.contractNumber || 'HDLD-2026'}.pdf
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Hợp đồng đã ký · PDF
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownloadContractPDF(selectedContract);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  title="Tải xuống hợp đồng PDF"
                >
                  <LuDownload size={17} />
                </button>
              </div>

              {/* 5. Phụ lục hợp đồng */}
              <div style={sectionTitleStyle}>
                5. Phụ lục hợp đồng ({selectedContract.appendices?.length || 0})
              </div>
              {!selectedContract.appendices || selectedContract.appendices.length === 0 ? (
                <div style={{ padding: '16px 12px', textAlign: 'center', fontSize: '13px', color: 'var(--text-muted)' }}>
                  Chưa có phụ lục hợp đồng
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                  {selectedContract.appendices.map((app, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '8px',
                        padding: '10px 14px',
                        fontSize: '12.5px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--brand-primary)' }}>
                          {app.appendixNumber}
                        </span>
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          Ngày ký: {formatDateVN(app.signDate)} · Hiệu lực: {formatDateVN(app.effectiveDate)}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-primary)', marginBottom: (app.newBasicSalary || app.newAllowance) ? '4px' : 0 }}>
                        {app.content}
                      </div>
                      {(app.newBasicSalary || app.newAllowance) && (
                        <div style={{ display: 'flex', gap: '16px', color: '#059669', fontSize: '12px', fontWeight: 600 }}>
                          {app.newBasicSalary && (
                            <span>Lương cơ bản mới: {app.newBasicSalary.toLocaleString('vi-VN')} đ</span>
                          )}
                          {app.newAllowance && (
                            <span>Phụ cấp mới: {app.newAllowance.toLocaleString('vi-VN')} đ</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* 6. Lịch sử thay đổi */}
              <div style={sectionTitleStyle}>6. Lịch sử thay đổi</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px', marginBottom: '18px' }}>
                {historyItems.map((item, idx) => (
                  <div key={idx} style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    <span style={{ fontWeight: 500 }}>{formatDateVN(item.date)}</span> · {item.action}
                  </div>
                ))}
              </div>

              {/* Footer Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 600,
                    padding: '6px 16px',
                    borderRadius: '999px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  Đóng
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadContractPDF(selectedContract)}
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 600,
                    padding: '6px 16px',
                    borderRadius: '999px',
                    border: '1px solid rgba(2, 132, 199, 0.28)',
                    background: 'rgba(14, 165, 233, 0.14)',
                    color: '#0284c7',
                    cursor: 'pointer',
                  }}
                >
                  Tải hợp đồng
                </button>

                {selectedContract.status === 'Active' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenAppendix(selectedContract)}
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 600,
                        padding: '6px 16px',
                        borderRadius: '999px',
                        border: '1px solid rgba(5, 150, 105, 0.28)',
                        background: 'rgba(16, 185, 129, 0.14)',
                        color: '#059669',
                        cursor: 'pointer',
                      }}
                    >
                      Thêm phụ lục
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenRenew(selectedContract)}
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 600,
                        padding: '6px 16px',
                        borderRadius: '999px',
                        border: '1px solid rgba(79, 70, 229, 0.28)',
                        background: 'rgba(79, 70, 229, 0.12)',
                        color: '#4f46e5',
                        cursor: 'pointer',
                      }}
                    >
                      Tái ký
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* 7. Modal: Renew Contract */}
      <Modal
        isOpen={showRenewModal && !!selectedContract}
        onClose={() => !submitting && setShowRenewModal(false)}
        title={`Gia hạn & Tái ký Hợp đồng: ${selectedContract?.contractNumber || ''}`}
        maxWidth="560px"
      >
        <form onSubmit={handleRenewSubmit}>
          <div style={{ background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '6px', padding: '10px 12px', fontSize: '12px', color: '#0284c7', marginBottom: '14px', lineHeight: 1.5 }}>
            Khi xác nhận tái ký, HĐLĐ hiện tại sẽ chuyển sang trạng thái <strong>Đã tái ký</strong>, đồng thời hệ thống tự động khởi tạo HĐLĐ mới trạng thái <strong>Đang hiệu lực</strong> kế thừa hồ sơ nhân sự.
          </div>

          {formError && (
            <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#f87171', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {formError}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số HĐLĐ mới <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="text"
                value={renewForm.contractNumber}
                onChange={(e) => setRenewForm(prev => ({ ...prev, contractNumber: e.target.value }))}
                required
                style={{ fontSize: '12px', fontFamily: 'monospace' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại HĐLĐ mới <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <select
                className="form-select"
                value={renewForm.contractType}
                onChange={(e) => setRenewForm(prev => ({ ...prev, contractType: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                {CREATE_CONTRACT_TYPE_OPTIONS.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày ký
              </label>
              <input
                className="form-input"
                type="date"
                value={renewForm.signDate}
                onChange={(e) => setRenewForm(prev => ({ ...prev, signDate: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày bắt đầu mới <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="date"
                value={renewForm.startDate}
                onChange={(e) => setRenewForm(prev => ({ ...prev, startDate: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày kết thúc mới
              </label>
              <input
                className="form-input"
                type="date"
                value={renewForm.endDate}
                onChange={(e) => setRenewForm(prev => ({ ...prev, endDate: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mức lương mới (VNĐ) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="1000"
                value={renewForm.basicSalary}
                onChange={(e) => setRenewForm(prev => ({ ...prev, basicSalary: Number(e.target.value) }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Phụ cấp mới (VNĐ)
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="1000"
                value={renewForm.allowance}
                onChange={(e) => setRenewForm(prev => ({ ...prev, allowance: Number(e.target.value) }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Hình thức trả lương
              </label>
              <select
                className="form-select"
                value={renewForm.paymentMethod}
                onChange={(e) => setRenewForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                <option value="Chuyển khoản">Chuyển khoản</option>
                <option value="Tiền mặt">Tiền mặt</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Chức danh công việc
              </label>
              <input
                className="form-input"
                type="text"
                value={renewForm.jobTitle}
                onChange={(e) => setRenewForm(prev => ({ ...prev, jobTitle: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Người ký đại diện
              </label>
              <input
                className="form-input"
                type="text"
                value={renewForm.signerName}
                onChange={(e) => setRenewForm(prev => ({ ...prev, signerName: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Ghi chú tái ký
            </label>
            <textarea
              className="form-input"
              rows="2"
              value={renewForm.note}
              onChange={(e) => setRenewForm(prev => ({ ...prev, note: e.target.value }))}
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowRenewModal(false)}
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
              {submitting ? 'Đang xử lý...' : 'Xác nhận tái ký'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 8. Modal: Add Appendix */}
      <Modal
        isOpen={showAppendixModal && !!selectedContract}
        onClose={() => !submitting && setShowAppendixModal(false)}
        title={`Lập Phụ lục HĐLĐ: ${selectedContract?.contractNumber || ''}`}
        maxWidth="500px"
      >
        <form onSubmit={handleAppendixSubmit}>
          {formError && (
            <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#f87171', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {formError}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số phụ lục <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="text"
                value={appendixForm.appendixNumber}
                onChange={(e) => setAppendixForm(prev => ({ ...prev, appendixNumber: e.target.value }))}
                required
                style={{ fontSize: '12px', fontFamily: 'monospace' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại điều chỉnh <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <select
                className="form-select"
                value={appendixForm.adjustmentType}
                onChange={(e) => setAppendixForm(prev => ({ ...prev, adjustmentType: e.target.value }))}
                style={{ fontSize: '12px' }}
              >
                <option value="Salary">Điều chỉnh Lương & Thu nhập</option>
                <option value="Position">Thay đổi Chức danh & Vị trí</option>
                <option value="Terms">Kéo dài Thời hạn HĐ</option>
                <option value="Other">Điều khoản pháp lý khác</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày ký
              </label>
              <input
                className="form-input"
                type="date"
                value={appendixForm.signDate}
                onChange={(e) => setAppendixForm(prev => ({ ...prev, signDate: e.target.value }))}
                style={{ fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ngày có hiệu lực <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input
                className="form-input"
                type="date"
                value={appendixForm.effectiveDate}
                onChange={(e) => setAppendixForm(prev => ({ ...prev, effectiveDate: e.target.value }))}
                required
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>

          {appendixForm.adjustmentType === 'Salary' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Lương cơ bản mới (VNĐ)
                </label>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Để trống nếu không đổi"
                  value={appendixForm.newBasicSalary}
                  onChange={(e) => setAppendixForm(prev => ({ ...prev, newBasicSalary: Number(e.target.value) }))}
                  style={{ fontSize: '12px' }}
                />
              </div>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Phụ cấp mới (VNĐ)
                </label>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Để trống nếu không đổi"
                  value={appendixForm.newAllowance}
                  onChange={(e) => setAppendixForm(prev => ({ ...prev, newAllowance: Number(e.target.value) }))}
                  style={{ fontSize: '12px' }}
                />
              </div>
            </div>
          )}

          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Nội dung điều chỉnh chi tiết <span style={{ color: 'var(--status-danger-text)' }}>*</span>
            </label>
            <textarea
              className="form-input"
              rows="3"
              placeholder="VD: Điều chỉnh tăng lương cơ bản từ 12.000.000đ lên 15.000.000đ theo quyết định đánh giá kỳ Q3..."
              value={appendixForm.content}
              onChange={(e) => setAppendixForm(prev => ({ ...prev, content: e.target.value }))}
              required
              style={{ fontSize: '12px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowAppendixModal(false)}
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
              {submitting ? 'Đang lưu...' : 'Lập phụ lục'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ContractManagement;
