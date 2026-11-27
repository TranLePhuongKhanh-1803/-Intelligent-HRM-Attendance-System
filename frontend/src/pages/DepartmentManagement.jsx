import React, { useState, useEffect, useMemo } from 'react';
import { 
  LuBuilding2, 
  LuUsers, 
  LuUserCheck, 
  LuPlus, 
  LuSearch, 
  LuPencil, 
  LuTrash2, 
  LuShieldAlert, 
  LuCrown, 
  LuNetwork, 
  LuList, 
  LuChevronDown, 
  LuChevronRight,
  LuX,
  LuCheck,
  LuUserX,
  LuFilter,
  LuSparkles,
  LuBriefcase,
  LuShieldCheck,
  LuTrendingUp,
  LuTriangleAlert
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';

const DepartmentManagement = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('tree'); // 'tree' | 'table' | 'positions'
  const [departments, setDepartments] = useState([]);
  const [positions, setPositions] = useState([]);
  const [orgTree, setOrgTree] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals: Department
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '' });

  // Modals: Position
  const [showPosModal, setShowPosModal] = useState(false);
  const [editingPos, setEditingPos] = useState(null);
  const [posForm, setPosForm] = useState({ name: '', code: '', baseAllowance: 0, description: '', isActive: true });

  const [showAppointModal, setShowAppointModal] = useState(false);
  const [selectedDeptForAppoint, setSelectedDeptForAppoint] = useState(null);
  const [appointCandidates, setAppointCandidates] = useState([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [appointSubmitting, setAppointSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Expanded departments in tree view
  const [expandedDepts, setExpandedDepts] = useState({});

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [deptRes, treeRes, posRes] = await Promise.all([
        api.get('/departments'),
        api.get('/departments/structure/tree'),
        api.get('/positions').catch(() => ({ data: [] }))
      ]);

      const rawTree = (treeRes.data || []).map((d) => {
        const inferredMgr =
          d.manager ||
          (d.employees || []).find((e) => {
            if (e.isActive === false) return false;
            const posName = (e.position?.name || '').toLowerCase();
            return (
              e.role === 'manager' ||
              posName.includes('trưởng phòng') ||
              posName.includes('manager')
            );
          }) ||
          null;
        return {
          ...d,
          manager: inferredMgr,
        };
      });

      const treeMgrMap = new Map(rawTree.map((d) => [String(d._id), d.manager]));
      const rawDepts = (deptRes.data || []).map((d) => ({
        ...d,
        managerId: d.managerId || treeMgrMap.get(String(d._id)) || null,
      }));

      setDepartments(rawDepts);
      setOrgTree(rawTree);
      setPositions(posRes.data || []);
      
      // Auto expand all depts by default
      const initialExpand = {};
      (treeRes.data || []).forEach(d => {
        initialExpand[d._id] = true;
      });
      setExpandedDepts(initialExpand);
    } catch (err) {
      console.error('Error fetching department data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDeptModal = (dept = null) => {
    setModalError('');
    if (dept) {
      setEditingDept(dept);
      setDeptForm({
        name: dept.name,
        code: dept.code,
        description: dept.description || ''
      });
    } else {
      setEditingDept(null);
      setDeptForm({ name: '', code: '', description: '' });
    }
    setShowDeptModal(true);
  };

  const handleDeptSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    try {
      if (editingDept) {
        await api.put(`/departments/${editingDept._id}`, deptForm);
      } else {
        await api.post('/departments', deptForm);
      }
      setShowDeptModal(false);
      await fetchData();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Có lỗi xảy ra khi lưu phòng ban');
    }
  };

  const handleDeleteDept = async (id, name) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa phòng ban "${name}"? Hành động này sẽ ảnh hưởng đến nhân sự thuộc phòng.`)) return;
    try {
      await api.delete(`/departments/${id}`);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể xóa phòng ban');
    }
  };

  // Position CRUD Handlers
  const handleOpenPosModal = (pos = null) => {
    setModalError('');
    if (pos) {
      setEditingPos(pos);
      setPosForm({
        name: pos.name,
        code: pos.code,
        baseAllowance: pos.baseAllowance || 0,
        description: pos.description || '',
        isActive: pos.isActive !== false
      });
    } else {
      setEditingPos(null);
      setPosForm({ name: '', code: '', baseAllowance: 0, description: '', isActive: true });
    }
    setShowPosModal(true);
  };

  const handlePosSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    try {
      if (editingPos) {
        await api.put(`/positions/${editingPos._id}`, posForm);
      } else {
        await api.post('/positions', posForm);
      }
      setShowPosModal(false);
      await fetchData();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Có lỗi xảy ra khi lưu chức vụ');
    }
  };

  const handleDeletePos = async (id, name) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa chức vụ "${name}"?`)) return;
    try {
      await api.delete(`/positions/${id}`);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể xóa chức vụ');
    }
  };

  // UC-47: Open Appointment Modal
  const handleOpenAppoint = async (dept) => {
    setSelectedDeptForAppoint(dept);
    setSelectedCandidateId(dept.manager?._id || dept.managerId?._id || '');
    setModalError('');
    setShowAppointModal(true);

    try {
      const res = await api.get('/employees');
      const empList = res.data.employees || res.data || [];
      const filtered = empList.filter(e => 
        (e.department?._id === dept._id || e.department === dept._id || e.department?.name === dept.name) && e.isActive !== false
      );
      setAppointCandidates(filtered);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAppointSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!selectedDeptForAppoint) return;

    try {
      setAppointSubmitting(true);
      await api.post(`/departments/${selectedDeptForAppoint._id}/appoint`, {
        managerId: selectedCandidateId || null
      });
      setShowAppointModal(false);
      await fetchData();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Lỗi khi thực hiện bổ nhiệm trưởng phòng');
    } finally {
      setAppointSubmitting(false);
    }
  };

  const toggleExpand = (id) => {
    setExpandedDepts(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const isSuperAdmin = user?.role === 'admin';
  const totalEmployees = orgTree.reduce((sum, d) => sum + (d.headcount || 0), 0);
  const staffedDepts = departments.filter(d => d.managerId).length;
  const vacantDepts = Math.max(0, departments.length - staffedDepts);

  // Filtered departments for table
  const filteredDepartments = useMemo(() => {
    return departments.filter(d => {
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      const name = d.name?.toLowerCase() || '';
      const code = d.code?.toLowerCase() || '';
      const manager = d.managerId?.name?.toLowerCase() || '';
      return name.includes(q) || code.includes(q) || manager.includes(q);
    });
  }, [departments, searchTerm]);

  // Filtered Org Tree
  const filteredOrgTree = useMemo(() => {
    if (!searchTerm) return orgTree;
    const q = searchTerm.toLowerCase();
    return orgTree.filter(d => 
      d.name?.toLowerCase().includes(q) ||
      d.code?.toLowerCase().includes(q) ||
      d.manager?.name?.toLowerCase().includes(q) ||
      d.employees?.some(e => e.name?.toLowerCase().includes(q) || e.employeeCode?.toLowerCase().includes(q))
    );
  }, [orgTree, searchTerm]);

  // Filtered Positions for table
  const filteredPositions = useMemo(() => {
    if (!searchTerm) return positions;
    const q = searchTerm.toLowerCase();
    return positions.filter(p =>
      p.name?.toLowerCase().includes(q) ||
      p.code?.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q)
    );
  }, [positions, searchTerm]);

  const positionColumns = [
    {
      header: 'Mã chức vụ',
      key: 'code',
      render: (row) => (
        <span style={{
          fontFamily: 'monospace',
          fontWeight: 700,
          color: '#2563eb',
          background: 'rgba(37, 99, 235, 0.1)',
          padding: '3px 8px',
          borderRadius: '6px',
          fontSize: '12px'
        }}>
          {row.code}
        </span>
      )
    },
    {
      header: 'Tên chức vụ & Mô tả',
      key: 'name',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
            {row.name}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
            {row.description || 'Chức danh chuyên môn / quản lý trong doanh nghiệp'}
          </div>
        </div>
      )
    },
    {
      header: 'Phụ cấp chức vụ định mức',
      key: 'baseAllowance',
      render: (row) => (
        <strong style={{ color: '#059669', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          {(row.baseAllowance || 0).toLocaleString('vi-VN')} VNĐ
        </strong>
      )
    },
    {
      header: 'Trạng thái',
      key: 'isActive',
      render: (row) => (
        <span style={{
          fontSize: '11px',
          fontWeight: 600,
          padding: '3px 9px',
          borderRadius: '999px',
          background: row.isActive !== false ? 'rgba(16, 185, 129, 0.12)' : 'rgba(148, 163, 184, 0.15)',
          color: row.isActive !== false ? '#059669' : 'var(--text-muted)'
        }}>
          {row.isActive !== false ? 'Đang áp dụng' : 'Ngừng sử dụng'}
        </span>
      )
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
          {isSuperAdmin && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleOpenPosModal(row)}
                title="Chỉnh sửa chức vụ"
                style={{ padding: '4px 8px', fontSize: '12px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <LuPencil size={13} />
                <span>Sửa</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleDeletePos(row._id, row.name)}
                title="Xóa chức vụ"
                style={{ padding: '4px 8px', fontSize: '12px', height: '28px', color: 'var(--accent-danger, #ef4444)' }}
              >
                <LuTrash2 size={13} />
              </button>
            </>
          )}
        </div>
      )
    }
  ];

  // Columns for DataTable
  const departmentColumns = [
    {
      header: 'Mã phòng ban',
      key: 'code',
      render: (row) => (
        <span style={{ 
          fontFamily: 'monospace', 
          fontWeight: 700, 
          color: 'var(--brand-primary, #6366f1)',
          background: 'rgba(99, 102, 241, 0.1)',
          padding: '3px 8px',
          borderRadius: '6px',
          fontSize: '12px'
        }}>
          {row.code}
        </span>
      )
    },
    {
      header: 'Tên phòng ban & Chức năng',
      key: 'name',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
            {row.name}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', maxWidth: '320px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {row.description || 'Chưa có mô tả chức năng'}
          </div>
        </div>
      )
    },
    {
      header: 'Trưởng phòng bổ nhiệm',
      key: 'manager',
      render: (row) => {
        if (row.managerId) {
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10b981', fontWeight: 600, fontSize: '13px' }}>
              <div style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                fontWeight: 700
              }}>
                <LuCrown size={14} style={{ color: '#f59e0b' }} />
              </div>
              <div>
                <span>{row.managerId.name}</span>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 400 }}>
                  {row.managerId.email}
                </div>
              </div>
            </div>
          );
        }
        return (
          <span style={{ 
            fontSize: '11px', 
            color: '#f59e0b', 
            fontWeight: 600,
            background: 'rgba(245, 158, 11, 0.1)',
            padding: '3px 8px',
            borderRadius: '6px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px'
          }}>
            <LuTriangleAlert size={12} />
            Khuyết vị trí (Cần bổ nhiệm)
          </span>
        );
      }
    },
    {
      header: 'Quy mô nhân sự',
      key: 'employees',
      render: (row) => {
        const count = row.employeeCount || 0;
        const percent = totalEmployees > 0 ? Math.round((count / totalEmployees) * 100) : 0;
        return (
          <div style={{ minWidth: '120px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                {count} nhân sự
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {percent}%
              </span>
            </div>
            <div style={{ width: '100%', height: '4px', background: 'var(--border-color)', borderRadius: '2px', overflow: 'hidden' }}>
              <div style={{ width: `${percent}%`, height: '100%', background: 'var(--accent-primary)', borderRadius: '2px' }} />
            </div>
          </div>
        );
      }
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
          {isSuperAdmin && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleOpenAppoint(row)}
                title="Quyết định Bổ nhiệm Trưởng phòng"
                style={{ padding: '4px 10px', fontSize: '12px', height: '28px', color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <LuCrown size={14} />
                <span>Bổ nhiệm</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleOpenDeptModal(row)}
                title="Chỉnh sửa thông tin"
                style={{ padding: '4px 8px', fontSize: '12px', height: '28px' }}
              >
                <LuPencil size={13} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleDeleteDept(row._id, row.name)}
                title="Xóa phòng ban"
                style={{ padding: '4px 8px', fontSize: '12px', height: '28px', color: 'var(--accent-danger, #ef4444)' }}
              >
                <LuTrash2 size={13} />
              </button>
            </>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="page-container">
      {/* 1. SaaS Hero Panel */}
      <div className="saas-hero-panel">
        <div>
          <div className="saas-breadcrumbs">
            <span>HỆ THỐNG HRM</span>
            <span>/</span>
            <span>QUẢN TRỊ DOANH NGHIỆP</span>
            <span>/</span>
            <span className="active">CƠ CẤU TỔ CHỨC & BỔ NHIỆM</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.2), rgba(37, 99, 235, 0.2))',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-primary)',
              flexShrink: 0
            }}>
              <LuBuilding2 size={22} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  Cơ cấu Tổ chức & Định biên Doanh nghiệp
                </h1>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  color: '#34d399',
                  fontSize: '11px',
                  fontWeight: 600
                }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                  {departments.length} Khối chức năng
                </span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Sơ đồ hóa cấu trúc tổ chức, phân bổ nhân sự định biên và phê duyệt các Quyết định bổ nhiệm Trưởng phòng chuyên môn.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Segmented Tab Switcher */}
          <div className="saas-pill-tabs">
            <button
              type="button"
              onClick={() => setActiveTab('tree')}
              className={`saas-pill-tab ${activeTab === 'tree' ? 'active' : ''}`}
            >
              <LuNetwork size={14} />
              <span>Sơ đồ Khối (Org Chart)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('table')}
              className={`saas-pill-tab ${activeTab === 'table' ? 'active' : ''}`}
            >
              <LuList size={14} />
              <span>Phòng ban ({departments.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('positions')}
              className={`saas-pill-tab ${activeTab === 'positions' ? 'active' : ''}`}
            >
              <LuBriefcase size={14} />
              <span>Danh mục Chức vụ ({positions.length})</span>
            </button>
          </div>

          {isSuperAdmin && (
            <button 
              type="button"
              className="btn btn-primary"
              onClick={() => activeTab === 'positions' ? handleOpenPosModal() : handleOpenDeptModal()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: 600 }}
            >
              <LuPlus size={16} />
              <span>{activeTab === 'positions' ? 'Thêm chức vụ mới' : 'Thêm phòng ban mới'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SaaS 4-Metric Command Strip */}
      <div className="saas-metric-grid">
        {/* Metric 1 */}
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-title">Tổng số phòng ban</span>
            <div className="saas-metric-icon-box indigo">
              <LuBuilding2 />
            </div>
          </div>
          <div>
            <div className="saas-metric-value">{departments.length}</div>
          </div>
          <div className="saas-metric-footer">
            <span>Khối phòng ban chức năng</span>
            <span style={{ color: '#6366f1', fontWeight: 600 }}>100% Active</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-title">Quy mô nhân sự</span>
            <div className="saas-metric-icon-box sky">
              <LuUsers />
            </div>
          </div>
          <div>
            <div className="saas-metric-value">{totalEmployees}</div>
          </div>
          <div className="saas-metric-footer">
            <span>Đã định biên phòng ban</span>
            <span style={{ color: '#0ea5e9', fontWeight: 600 }}>Chính thức</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-title">Đã bổ nhiệm Trưởng phòng</span>
            <div className="saas-metric-icon-box emerald">
              <LuCrown />
            </div>
          </div>
          <div>
            <div className="saas-metric-value">{staffedDepts} <span style={{ fontSize: '14px', color: 'var(--text-muted)', fontWeight: 500 }}>/ {departments.length}</span></div>
          </div>
          <div className="saas-metric-footer">
            <span>Tỷ lệ kiện toàn:</span>
            <span style={{ color: '#10b981', fontWeight: 700 }}>
              {departments.length > 0 ? Math.round((staffedDepts / departments.length) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Metric 4 */}
        <div className="saas-metric-card">
          <div className="saas-metric-header">
            <span className="saas-metric-title">Khuyết vị trí Lãnh đạo</span>
            <div className="saas-metric-icon-box amber">
              <LuShieldAlert />
            </div>
          </div>
          <div>
            <div className="saas-metric-value" style={{ color: vacantDepts > 0 ? '#f59e0b' : 'var(--text-primary)' }}>
              {vacantDepts}
            </div>
          </div>
          <div className="saas-metric-footer">
            <span>{vacantDepts > 0 ? 'Cần bổ nhiệm sớm' : 'Đầy đủ nhân sự lãnh đạo'}</span>
            <span style={{ color: vacantDepts > 0 ? '#f59e0b' : '#10b981', fontWeight: 600 }}>
              {vacantDepts > 0 ? 'Cảnh báo' : 'Tối ưu'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. SaaS Workspace (2-Column Hub-and-Spoke Pattern) */}
      <div className="saas-workspace-2col">
        {/* Main Workspace (Left) */}
        <div>
          {/* TAB 1: SƠ ĐỒ CƠ CẤU TỔ CHỨC (ORG CHART HUBS) */}
          {activeTab === 'tree' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Search & Filter Toolbar inside Card View */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '12px 16px',
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                flexWrap: 'wrap'
              }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '220px', maxWidth: '380px' }}>
                  <LuSearch style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={14} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Tìm tên phòng ban, mã PB, trưởng phòng hoặc nhân sự..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ paddingLeft: '34px', height: '34px', fontSize: '12.5px' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Hiển thị <strong>{filteredOrgTree.length}</strong> / {departments.length} phòng ban
                  </span>
                  {searchTerm && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setSearchTerm('')}
                      style={{ height: '30px', padding: '0 10px', fontSize: '11.5px' }}
                    >
                      Xóa lọc
                    </button>
                  )}
                </div>
              </div>

              {loading ? (
                <LoadingState message="Đang nạp sơ đồ cơ cấu tổ chức..." />
              ) : filteredOrgTree.length === 0 ? (
                <div style={{
                  padding: '48px 24px',
                  textAlign: 'center',
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--radius-lg)',
                  border: '1px solid var(--border-color)'
                }}>
                  <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--bg-tertiary)', margin: '0 auto 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                    <LuBuilding2 size={24} />
                  </div>
                  <h3 style={{ margin: '0 0 6px', fontSize: '15px', color: 'var(--text-primary)' }}>Không tìm thấy phòng ban</h3>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>Thử từ khóa tìm kiếm khác hoặc nhấn "Thêm phòng ban mới" phía trên.</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                  {filteredOrgTree.map((dept) => {
                    const isExpanded = expandedDepts[dept._id];
                    const hasManager = Boolean(dept.manager);
                    const percentOfCompany = totalEmployees > 0 ? Math.round((dept.headcount / totalEmployees) * 100) : 0;

                    return (
                      <div 
                        key={dept._id}
                        style={{
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-color)',
                          borderRadius: 'var(--radius-lg)',
                          overflow: 'hidden',
                          boxShadow: 'var(--shadow-sm)',
                          display: 'flex',
                          flexDirection: 'column',
                          transition: 'all var(--transition-fast)'
                        }}
                      >
                        {/* 1. Department Card Header */}
                        <div style={{
                          padding: '14px 18px',
                          background: 'var(--bg-secondary)',
                          borderBottom: '1px solid var(--border-color)',
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: '12px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                            <div style={{
                              padding: '8px',
                              borderRadius: '10px',
                              background: 'rgba(99, 102, 241, 0.1)',
                              color: 'var(--brand-primary, #6366f1)',
                              border: '1px solid rgba(99, 102, 241, 0.2)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              marginTop: '2px'
                            }}>
                              <LuBuilding2 size={18} />
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                  {dept.name}
                                </h3>
                                <span style={{
                                  fontFamily: 'monospace',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  background: 'var(--bg-tertiary)',
                                  color: 'var(--text-muted)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  border: '1px solid var(--border-color)'
                                }}>
                                  {dept.code}
                                </span>
                              </div>
                              <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)', lineClamp: 1, WebkitLineClamp: 1, display: '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                {dept.description || 'Chức năng quản lý nghiệp vụ bộ phận'}
                              </p>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            {isSuperAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDeptModal(dept)}
                                  className="btn-icon"
                                  title="Chỉnh sửa thông tin phòng ban"
                                  style={{ width: '28px', height: '28px', borderRadius: '6px' }}
                                >
                                  <LuPencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDept(dept._id, dept.name)}
                                  className="btn-icon"
                                  title="Xóa phòng ban"
                                  style={{ width: '28px', height: '28px', borderRadius: '6px', color: 'var(--accent-danger)' }}
                                >
                                  <LuTrash2 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* 2. Manager Spotlight Box */}
                        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px', letterSpacing: '0.5px' }}>
                            Trưởng phòng chuyên môn
                          </div>

                          {hasManager ? (
                            <div style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              background: 'rgba(16, 185, 129, 0.05)',
                              border: '1px solid rgba(16, 185, 129, 0.2)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{
                                  position: 'relative',
                                  width: '34px',
                                  height: '34px',
                                  borderRadius: '50%',
                                  background: 'linear-gradient(135deg, #10b981, #059669)',
                                  color: 'white',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 700,
                                  fontSize: '13px'
                                }}>
                                  {dept.manager.name?.charAt(0)?.toUpperCase()}
                                  <div style={{
                                    position: 'absolute',
                                    bottom: '-2px',
                                    right: '-2px',
                                    width: '14px',
                                    height: '14px',
                                    borderRadius: '50%',
                                    background: '#f59e0b',
                                    color: 'white',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}>
                                    <LuCrown size={9} />
                                  </div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                    {dept.manager.name}
                                  </div>
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                    {dept.manager.position?.name || 'Trưởng phòng'} • {dept.manager.employeeCode || dept.manager.email}
                                  </div>
                                </div>
                              </div>

                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  onClick={() => handleOpenAppoint(dept)}
                                  title="Thay đổi Trưởng phòng"
                                  style={{ fontSize: '11.5px', padding: '4px 8px', height: '26px' }}
                                >
                                  Thay đổi
                                </button>
                              )}
                            </div>
                          ) : (
                            <div style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              background: 'rgba(245, 158, 11, 0.06)',
                              border: '1px dashed rgba(245, 158, 11, 0.35)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <LuTriangleAlert size={18} style={{ color: '#f59e0b', flexShrink: 0 }} />
                                <div>
                                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#f59e0b' }}>
                                    Khuyết Trưởng phòng
                                  </div>
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                    Chưa có quyết định bổ nhiệm
                                  </div>
                                </div>
                              </div>

                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  onClick={() => handleOpenAppoint(dept)}
                                  style={{ fontSize: '11.5px', padding: '4px 10px', height: '26px', background: '#f59e0b', borderColor: '#f59e0b' }}
                                >
                                  Bổ nhiệm ngay
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 3. Capacity & Headcount Progress Bar */}
                        <div style={{ padding: '12px 18px', background: 'var(--bg-glass)', borderBottom: '1px solid var(--border-color)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', marginBottom: '6px' }}>
                            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                              Định biên nhân sự: <strong style={{ color: 'var(--text-primary)' }}>{dept.headcount}</strong> thành viên
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
                              {percentOfCompany}% quy mô
                            </span>
                          </div>
                          <div style={{ width: '100%', height: '5px', background: 'var(--border-color)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{
                              width: `${Math.max(5, percentOfCompany)}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, #6366f1, #0ea5e9)',
                              borderRadius: '3px'
                            }} />
                          </div>
                        </div>

                        {/* 4. Collapsible Employees List */}
                        <div style={{ padding: '10px 18px', background: 'var(--bg-card)' }}>
                          <button
                            type="button"
                            onClick={() => toggleExpand(dept._id)}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: '4px 0',
                              fontSize: '12px',
                              fontWeight: 600,
                              color: 'var(--text-secondary)'
                            }}
                          >
                            <span>Danh sách nhân sự ({dept.headcount})</span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-primary)' }}>
                              {isExpanded ? 'Thu gọn' : 'Xem chi tiết'}
                              {isExpanded ? <LuChevronDown size={14} /> : <LuChevronRight size={14} />}
                            </span>
                          </button>

                          {isExpanded && (
                            <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto' }}>
                              {dept.employees.length === 0 ? (
                                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontStyle: 'italic', padding: '6px 0' }}>
                                  Chưa có nhân sự nào được phân bổ vào phòng này.
                                </div>
                              ) : (
                                dept.employees.map((emp) => {
                                  const isThisManager = dept.manager?._id === emp._id;
                                  return (
                                    <div
                                      key={emp._id}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '6px 10px',
                                        borderRadius: '8px',
                                        background: isThisManager ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-secondary)',
                                        border: isThisManager ? '1px solid rgba(245, 158, 11, 0.25)' : '1px solid var(--border-color)',
                                        fontSize: '12px'
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <div style={{
                                          width: '24px',
                                          height: '24px',
                                          borderRadius: '50%',
                                          background: 'var(--bg-tertiary)',
                                          color: 'var(--text-primary)',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          fontWeight: 700,
                                          fontSize: '10.5px'
                                        }}>
                                          {emp.name.charAt(0)}
                                        </div>
                                        <div>
                                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            {emp.name}
                                            {isThisManager && (
                                              <span style={{
                                                fontSize: '9.5px',
                                                fontWeight: 700,
                                                padding: '1px 5px',
                                                borderRadius: '3px',
                                                background: 'rgba(245, 158, 11, 0.2)',
                                                color: '#f59e0b'
                                              }}>
                                                Trưởng phòng
                                              </span>
                                            )}
                                          </div>
                                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                            {emp.position?.name || 'Nhân viên'} • {emp.employeeCode || emp.email}
                                          </div>
                                        </div>
                                      </div>
                                      <span style={{
                                        fontSize: '10px',
                                        fontWeight: 600,
                                        color: emp.isActive !== false ? '#10b981' : 'var(--text-muted)'
                                      }}>
                                        {emp.isActive !== false ? 'Active' : 'Inactive'}
                                      </span>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DANH MỤC PHÒNG BAN & TABLE VIEW */}
          {activeTab === 'table' && (
            <DataTable
              columns={departmentColumns}
              data={filteredDepartments}
              loading={loading}
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
              searchPlaceholder="Tìm kiếm tên phòng ban, mã PB, trưởng phòng..."
              emptyTitle="Chưa có dữ liệu phòng ban"
              emptyDescription="Nhấn Thêm phòng ban mới để khởi tạo danh mục phòng ban của doanh nghiệp."
            />
          )}

          {/* TAB 3: DANH MỤC CHỨC VỤ (POSITIONS) */}
          {activeTab === 'positions' && (
            <DataTable
              columns={positionColumns}
              data={filteredPositions}
              loading={loading}
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
              searchPlaceholder="Tìm kiếm tên chức vụ, mã chức vụ..."
              emptyTitle="Chưa có danh mục chức vụ"
              emptyDescription="Nhấn 'Thêm chức vụ mới' ở góc phải để thiết lập các chức danh và định mức phụ cấp chức vụ."
            />
          )}
        </div>

        {/* Side Management Hub (Right 340px) */}
        <div className="saas-side-panel">
          {/* Side Card 1: Ban Lãnh đạo đương nhiệm */}
          <div className="saas-side-card">
            <div className="saas-side-title">
              <LuCrown style={{ color: '#f59e0b' }} size={16} />
              <span>Ban Lãnh đạo Bộ phận ({staffedDepts}/{departments.length})</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {departments.map((dept) => {
                const mgr = dept.managerId;
                return (
                  <div 
                    key={dept._id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      fontSize: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: mgr ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                        color: mgr ? '#10b981' : '#f59e0b',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '11px',
                        flexShrink: 0
                      }}>
                        {mgr ? mgr.name.charAt(0) : '?'}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {mgr ? mgr.name : 'Chưa bổ nhiệm'}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {dept.name} ({dept.code})
                        </div>
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => handleOpenAppoint(dept)}
                        title="Bổ nhiệm"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--accent-primary)',
                          cursor: 'pointer',
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '2px 6px',
                          flexShrink: 0
                        }}
                      >
                        {mgr ? 'Đổi' : 'Bổ nhiệm'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Side Card 2: Phân bổ Nhân sự (Headcount Distribution) */}
          <div className="saas-side-card">
            <div className="saas-side-title">
              <LuUsers style={{ color: '#0ea5e9' }} size={16} />
              <span>Phân bổ Nhân sự theo Khối</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {orgTree.map((dept) => {
                const percent = totalEmployees > 0 ? Math.round((dept.headcount / totalEmployees) * 100) : 0;
                return (
                  <div key={dept._id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {dept.name}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {dept.headcount} người ({percent}%)
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: 'var(--border-color)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${percent}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, var(--accent-primary), #38bdf8)',
                        borderRadius: '3px'
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Side Card 3: Thẩm quyền & Nguyên tắc Điều hành */}
          <div className="saas-side-card" style={{ background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.05), rgba(37, 99, 235, 0.02))' }}>
            <div className="saas-side-title" style={{ color: 'var(--accent-primary)' }}>
              <LuShieldCheck size={16} />
              <span>Quy chế Phân quyền Lãnh đạo</span>
            </div>

            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div>
                <strong>• Trưởng phòng (Manager):</strong> Có thẩm quyền duyệt đơn nghỉ phép, đơn đi trễ, đơn OT, đăng tin phòng ban và lập đề xuất tuyển dụng & khen thưởng KPI.
              </div>
              <div>
                <strong>• Ban Giám đốc (Admin):</strong> Thẩm quyền cao nhất trong việc tạo phòng ban mới và ban hành Quyết định Bổ nhiệm / Miễn nhiệm Trưởng phòng.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. MODAL: BỔ NHIỆM TRƯỞNG PHÒNG (UC-47) */}
      <Modal
        isOpen={showAppointModal && !!selectedDeptForAppoint}
        onClose={() => setShowAppointModal(false)}
        title="Quyết định Bổ nhiệm Trưởng phòng"
        maxWidth="500px"
      >
        <form onSubmit={handleAppointSubmit}>
          <div style={{
            padding: '12px 14px',
            borderRadius: '10px',
            background: 'rgba(99, 102, 241, 0.08)',
            border: '1px solid rgba(99, 102, 241, 0.25)',
            color: 'var(--text-primary)',
            fontSize: '12.5px',
            lineHeight: 1.5,
            marginBottom: '16px'
          }}>
            Ban Giám đốc thực hiện quyền bổ nhiệm Trưởng phòng chuyên môn cho: 
            <strong style={{ color: 'var(--brand-primary, #6366f1)', marginLeft: '4px' }}>
              {selectedDeptForAppoint?.name} ({selectedDeptForAppoint?.code})
            </strong>. 
            Hệ thống sẽ tự động cấp vai trò <strong>Trưởng phòng (Manager)</strong> cho nhân sự được chọn.
          </div>

          {modalError && (
            <div style={{
              padding: '8px 12px',
              borderRadius: '6px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: 'var(--accent-danger, #ef4444)',
              fontSize: '12px',
              marginBottom: '12px'
            }}>
              {modalError}
            </div>
          )}

          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Chọn nhân sự bổ nhiệm thuộc phòng ban
            </label>
            <select
              className="form-select"
              value={selectedCandidateId}
              onChange={(e) => setSelectedCandidateId(e.target.value)}
              style={{ fontSize: '12.5px', width: '100%' }}
            >
              <option value="">-- Để trống: Miễn nhiệm Trưởng phòng hiện tại --</option>
              {appointCandidates.map(c => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.employeeCode || c.email}) - {c.position?.name || 'Nhân sự'}
                </option>
              ))}
            </select>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
              Chỉ danh sách nhân sự đang hoạt động (ACTIVE) trong phòng ban được phép bổ nhiệm.
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowAppointModal(false)}
              style={{ fontSize: '12.5px', padding: '6px 14px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={appointSubmitting}
              className="btn btn-primary"
              style={{ fontSize: '12.5px', padding: '6px 18px', fontWeight: 600 }}
            >
              {appointSubmitting ? 'Đang xử lý...' : 'Xác nhận Bổ nhiệm'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. MODAL: CREATE / EDIT DEPT */}
      <Modal
        isOpen={showDeptModal}
        onClose={() => setShowDeptModal(false)}
        title={editingDept ? 'Chỉnh sửa Phòng ban' : 'Thêm Phòng ban mới'}
        maxWidth="460px"
      >
        <form onSubmit={handleDeptSubmit}>
          {modalError && (
            <div style={{
              padding: '8px 12px',
              borderRadius: '6px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: 'var(--accent-danger, #ef4444)',
              fontSize: '12px',
              marginBottom: '12px'
            }}>
              {modalError}
            </div>
          )}

          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Tên phòng ban <span style={{ color: 'var(--accent-danger, #ef4444)' }}>*</span>
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="VD: Phòng Kỹ thuật & Công nghệ"
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              required
              style={{ fontSize: '12.5px' }}
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Mã phòng ban <span style={{ color: 'var(--accent-danger, #ef4444)' }}>*</span>
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="VD: IT"
              value={deptForm.code}
              onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
              required
              style={{ fontSize: '12.5px', fontFamily: 'monospace' }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Mô tả chức năng & nhiệm vụ
            </label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="Mô tả tóm tắt chức năng hoạt động..."
              value={deptForm.description}
              onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
              style={{ fontSize: '12.5px', resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowDeptModal(false)}
              style={{ fontSize: '12.5px', padding: '6px 14px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ fontSize: '12.5px', padding: '6px 18px', fontWeight: 600 }}
            >
              {editingDept ? 'Lưu thay đổi' : 'Tạo phòng ban'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. MODAL: CREATE / EDIT POSITION */}
      <Modal
        isOpen={showPosModal}
        onClose={() => setShowPosModal(false)}
        title={editingPos ? 'Chỉnh sửa Chức vụ' : 'Thêm Chức vụ mới'}
        maxWidth="480px"
      >
        <form onSubmit={handlePosSubmit}>
          {modalError && (
            <div style={{
              padding: '8px 12px',
              borderRadius: '6px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: 'var(--accent-danger, #ef4444)',
              fontSize: '12px',
              marginBottom: '12px'
            }}>
              {modalError}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mã chức vụ <span style={{ color: 'var(--accent-danger, #ef4444)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="VD: DEV_SR"
                value={posForm.code}
                onChange={(e) => setPosForm({ ...posForm, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })}
                required
                style={{ fontSize: '12.5px', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Tên chức vụ <span style={{ color: 'var(--accent-danger, #ef4444)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="VD: Trưởng phòng / Senior Dev"
                value={posForm.name}
                onChange={(e) => setPosForm({ ...posForm, name: e.target.value })}
                required
                style={{ fontSize: '12.5px' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Phụ cấp chức vụ định mức (VNĐ/tháng)
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              className="form-input"
              value={posForm.baseAllowance}
              onChange={(e) => setPosForm({ ...posForm, baseAllowance: Number(e.target.value) })}
              style={{ fontSize: '12.5px' }}
            />
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Mô tả trách nhiệm & tiêu chuẩn
            </label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="Mô tả tóm tắt phạm vi công việc của chức danh..."
              value={posForm.description}
              onChange={(e) => setPosForm({ ...posForm, description: e.target.value })}
              style={{ fontSize: '12.5px', resize: 'vertical' }}
            />
          </div>

          {editingPos && (
            <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                id="posActiveCheck"
                checked={posForm.isActive}
                onChange={(e) => setPosForm({ ...posForm, isActive: e.target.checked })}
                style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
              />
              <label htmlFor="posActiveCheck" style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-primary)', cursor: 'pointer' }}>
                Đang áp dụng trong hệ thống
              </label>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowPosModal(false)}
              style={{ fontSize: '12.5px', padding: '6px 14px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ fontSize: '12.5px', padding: '6px 18px', fontWeight: 600 }}
            >
              {editingPos ? 'Cập nhật chức vụ' : 'Tạo chức vụ'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default DepartmentManagement;
