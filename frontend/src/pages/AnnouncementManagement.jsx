import React, { useState, useEffect, useMemo } from 'react';
import {
  LuMegaphone,
  LuPlus,
  LuPencil,
  LuTrash2,
  LuEye,
  LuEyeOff,
  LuSearch,
  LuRefreshCw,
  LuBuilding2,
  LuGlobe,
  LuCircleCheck,
  LuTriangleAlert
} from 'react-icons/lu';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

const TYPE_OPTIONS = [
  { value: 'info', label: 'Thông tin chung', status: 'info' },
  { value: 'success', label: 'Tin vui / Khen thưởng', status: 'success' },
  { value: 'warning', label: 'Lưu ý quan trọng', status: 'warning' },
  { value: 'danger', label: 'Khẩn cấp / Bắt buộc', status: 'danger' },
];

const AnnouncementManagement = () => {
  const { user } = useAuth();
  const deptName = typeof user?.department === 'object' ? user?.department?.name : user?.department;
  const isHR =
    user?.role === 'admin' ||
    user?.permissions?.includes('manage_hr') ||
    (user?.role === 'manager' &&
      (deptName === 'HR' ||
        deptName?.toLowerCase()?.includes('hr') ||
        deptName?.toLowerCase()?.includes('nhân sự') ||
        deptName?.toLowerCase()?.includes('human resource')));

  const [announcements, setAnnouncements] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modals & Alerts
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    type: 'info',
    isActive: true,
    department: isHR ? 'All' : deptName || 'All',
  });

  useEffect(() => {
    fetchAnnouncements();
    if (isHR) {
      fetchDepartments();
    }
  }, [isHR]);

  const showToast = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 3500);
  };

  const fetchDepartments = async () => {
    try {
      const res = await api.get('/departments');
      setDepartments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      // Fallback gracefully
    }
  };

  const fetchAnnouncements = async () => {
    try {
      setLoading(true);
      const res = await api.get('/announcements');
      setAnnouncements(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      showToast('error', 'Không thể tải danh sách thông báo nội bộ.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (item = null) => {
    if (item) {
      setEditingId(item._id);
      setFormData({
        title: item.title || '',
        content: item.content || '',
        type: item.type || 'info',
        isActive: item.isActive !== false,
        department: isHR ? item.department || 'All' : deptName || item.department || 'All',
      });
    } else {
      setEditingId(null);
      setFormData({
        title: '',
        content: '',
        type: 'info',
        isActive: true,
        department: isHR ? 'All' : deptName || 'All',
      });
    }
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const payload = {
        ...formData,
        department: isHR ? formData.department : deptName || formData.department || 'All',
      };
      if (editingId) {
        await api.put(`/announcements/${editingId}`, payload);
        showToast('success', 'Đã cập nhật bản tin nội bộ thành công.');
      } else {
        await api.post('/announcements', payload);
        showToast('success', 'Đã đăng bản tin nội bộ mới thành công.');
      }
      setShowModal(false);
      fetchAnnouncements();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Lỗi khi lưu bản tin nội bộ!');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setSubmitting(true);
      await api.delete(`/announcements/${deleteTarget._id}`);
      showToast('success', 'Đã xóa bản tin nội bộ.');
      setDeleteTarget(null);
      fetchAnnouncements();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Không thể xóa bản tin này.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      await api.put(`/announcements/${item._id}`, { isActive: !item.isActive });
      showToast('success', item.isActive ? 'Đã ẩn bản tin khỏi bảng tin.' : 'Đã hiển thị lại bản tin.');
      fetchAnnouncements();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Không thể cập nhật trạng thái hiển thị.');
    }
  };

  const stats = useMemo(() => {
    const total = announcements.length;
    const active = announcements.filter((a) => a.isActive).length;
    const companyWide = announcements.filter((a) => !a.department || a.department === 'All').length;
    const departmentSpecific = total - companyWide;
    return { total, active, companyWide, departmentSpecific };
  }, [announcements]);

  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((item) => {
      const q = searchTerm.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.title?.toLowerCase().includes(q) ||
        item.content?.toLowerCase().includes(q) ||
        item.author?.name?.toLowerCase().includes(q);
      const matchType = filterType === 'all' || item.type === filterType;
      const matchStatus =
        filterStatus === 'all' ||
        (filterStatus === 'active' && item.isActive) ||
        (filterStatus === 'hidden' && !item.isActive);
      return matchSearch && matchType && matchStatus;
    });
  }, [announcements, searchTerm, filterType, filterStatus]);

  const columns = [
    {
      key: 'title',
      header: 'Nội dung bản tin',
      render: (row) => (
        <div style={{ maxWidth: '420px' }}>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.875rem', marginBottom: '3px' }}>
            {row?.title || '—'}
          </div>
          <div
            style={{
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              lineHeight: 1.45,
            }}
          >
            {row?.content || ''}
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Phạm vi hiển thị',
      render: (row) => {
        const deptVal = typeof row?.department === 'object' ? row?.department?.name : row?.department;
        const isAll = !deptVal || deptVal === 'All';
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.78rem',
              fontWeight: 600,
              padding: '4px 10px',
              borderRadius: '999px',
              background: isAll ? 'rgba(37, 99, 235, 0.1)' : 'rgba(139, 92, 246, 0.1)',
              color: isAll ? '#2563eb' : '#8b5cf6',
            }}
          >
            {isAll ? <LuGlobe size={13} /> : <LuBuilding2 size={13} />}
            {isAll ? 'Toàn công ty' : `Phòng ${String(deptVal).replace(/^phòng\s+/i, '')}`}
          </span>
        );
      },
    },
    {
      key: 'type',
      header: 'Phân loại',
      render: (row) => {
        const meta = TYPE_OPTIONS.find((t) => t.value === row?.type) || TYPE_OPTIONS[0];
        return <StatusBadge status={meta.status} text={meta.label} />;
      },
    },
    {
      key: 'author',
      header: 'Người đăng & Thời gian',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--text-primary)' }}>
            {row?.author?.name || 'Ban Quản trị'}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {row?.createdAt ? new Date(row.createdAt).toLocaleDateString('vi-VN') : '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'isActive',
      header: 'Trạng thái',
      render: (row) => {
        const val = row?.isActive !== false;
        const rowDept = typeof row?.department === 'object' ? row?.department?.name : row?.department;
        const canModify =
          isHR ||
          String(row?.author?._id || row?.author) === String(user?._id) ||
          (deptName && rowDept && String(rowDept).toLowerCase() === String(deptName).toLowerCase());
        return (
          <button
            type="button"
            onClick={() => canModify && handleToggleActive(row)}
            disabled={!canModify}
            title={canModify ? 'Nhấn để chuyển đổi trạng thái hiển thị' : 'Bản tin toàn công ty (chỉ xem)'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '999px',
              border: '1px solid',
              borderColor: val ? 'rgba(16, 185, 129, 0.3)' : 'var(--border-subtle)',
              background: val ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-elevated)',
              color: val ? '#10b981' : 'var(--text-muted)',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: canModify ? 'pointer' : 'default',
            }}
          >
            {val ? <LuEye size={13} /> : <LuEyeOff size={13} />}
            {val ? 'Đang hiển thị' : 'Đã ẩn'}
          </button>
        );
      },
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (row) => {
        const rowDept = typeof row?.department === 'object' ? row?.department?.name : row?.department;
        const canModify =
          isHR ||
          String(row?.author?._id || row?.author) === String(user?._id) ||
          (deptName && rowDept && String(rowDept).toLowerCase() === String(deptName).toLowerCase());
        if (!canModify) {
          return (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              Bản tin chung
            </span>
          );
        }
        return (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 10px', fontSize: '0.75rem' }}
              onClick={() => handleOpenModal(row)}
              title="Chỉnh sửa bản tin"
            >
              <LuPencil size={14} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 10px', fontSize: '0.75rem', color: 'var(--color-danger)' }}
              onClick={() => setDeleteTarget(row)}
              title="Xóa bản tin"
            >
              <LuTrash2 size={14} />
            </button>
          </div>
        );
      },
    },
  ];

  const deptSelectOptions = useMemo(() => {
    const names = departments.map((d) => d.name).filter(Boolean);
    const defaults = ['IT', 'HR', 'Accounting', 'Marketing'];
    return Array.from(new Set([...names, ...defaults]));
  }, [departments]);

  return (
    <div className="page-container">
      {/* Feedback Toast */}
      {feedback && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.85rem',
            fontWeight: 600,
            background: feedback.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            color: feedback.type === 'success' ? '#10b981' : '#ef4444',
            border: `1px solid ${feedback.type === 'success' ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)'}`,
          }}
        >
          {feedback.type === 'success' ? <LuCircleCheck size={17} /> : <LuTriangleAlert size={17} />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Hero Header */}
      <div className="saas-hero-panel">
        <div>
          <div className="saas-eyebrow">
            <LuMegaphone size={13} />
            <span>Truyền thông nội bộ • {isHR ? 'Toàn công ty' : `Phòng ${deptName || 'Chuyên môn'}`}</span>
          </div>
          <h1 className="saas-hero-title">Quản lý Bảng tin Nội bộ</h1>
          <p className="saas-hero-subtitle">
            Đăng tải và quản lý các thông báo điều hành, chính sách mới và sự kiện hiển thị trực tiếp trên Dashboard của nhân viên.
          </p>
        </div>
        <div className="page-actions" style={{ display: 'flex', gap: '10px' }}>
          <button type="button" className="btn btn-secondary" onClick={fetchAnnouncements}>
            <LuRefreshCw size={15} />
            <span>Làm mới</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => handleOpenModal()}>
            <LuPlus size={16} />
            <span>Đăng bản tin mới</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="saas-metric-grid" style={{ marginBottom: '20px' }}>
        <div className="saas-metric-card">
          <div>
            <div className="saas-metric-label">Tổng số bản tin</div>
            <div className="saas-metric-value">{stats.total}</div>
            <div className="saas-metric-meta">Bản tin đã tạo trên hệ thống</div>
          </div>
          <div className="saas-metric-icon accent">
            <LuMegaphone size={20} />
          </div>
        </div>
        <div className="saas-metric-card">
          <div>
            <div className="saas-metric-label">Đang hiển thị</div>
            <div className="saas-metric-value" style={{ color: 'var(--color-success)' }}>{stats.active}</div>
            <div className="saas-metric-meta">Hiển thị trên Dashboard nhân sự</div>
          </div>
          <div className="saas-metric-icon success">
            <LuEye size={20} />
          </div>
        </div>
        <div className="saas-metric-card">
          <div>
            <div className="saas-metric-label">Phạm vi Toàn công ty</div>
            <div className="saas-metric-value">{stats.companyWide}</div>
            <div className="saas-metric-meta">Thông báo chung toàn doanh nghiệp</div>
          </div>
          <div className="saas-metric-icon info">
            <LuGlobe size={20} />
          </div>
        </div>
        <div className="saas-metric-card">
          <div>
            <div className="saas-metric-label">Thông báo Phòng ban</div>
            <div className="saas-metric-value">{stats.departmentSpecific}</div>
            <div className="saas-metric-meta">Bản tin chuyên biệt theo đơn vị</div>
          </div>
          <div className="saas-metric-icon warning">
            <LuBuilding2 size={20} />
          </div>
        </div>
      </div>

      {/* Filter Bar + Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '380px' }}>
            <LuSearch
              size={15}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Tìm theo tiêu đề, nội dung hoặc người đăng..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '170px' }}
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="all">Tất cả phân loại</option>
              {TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '155px' }}
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hiển thị</option>
              <option value="hidden">Đang ẩn</option>
            </select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredAnnouncements}
          loading={loading}
          emptyTitle="Chưa có bản tin nội bộ nào"
          emptyDescription="Nhấn nút 'Đăng bản tin mới' ở góc phải để tạo thông báo gửi đến nhân sự."
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingId ? 'Chỉnh sửa bản tin nội bộ' : 'Đăng bản tin nội bộ mới'}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)} disabled={submitting}>
              Hủy
            </button>
            <button type="submit" form="announcement-form" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Đang lưu...' : editingId ? 'Cập nhật bản tin' : 'Đăng bản tin'}
            </button>
          </>
        }
      >
        <form id="announcement-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Tiêu đề bản tin *</label>
            <input
              required
              className="form-input"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="VD: Thông báo lịch nghỉ lễ / Họp giao ban đầu tháng"
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Nội dung chi tiết *</label>
            <textarea
              required
              className="form-input"
              rows={5}
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              placeholder="Nhập nội dung thông báo chi tiết gửi đến nhân viên..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Phân loại bản tin</label>
              <select
                className="form-select"
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              >
                {TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Trạng thái hiển thị</label>
              <select
                className="form-select"
                value={formData.isActive ? 'true' : 'false'}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.value === 'true' })}
              >
                <option value="true">Hiển thị ngay</option>
                <option value="false">Lưu nháp (Ẩn)</option>
              </select>
            </div>
          </div>

          {isHR ? (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Phạm vi đối tượng nhận tin</label>
              <select
                className="form-select"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              >
                <option value="All">Toàn công ty</option>
                {deptSelectOptions.map((dName) => (
                  <option key={dName} value={dName}>
                    Phòng {dName}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Phạm vi đối tượng nhận tin</label>
              <input
                className="form-input"
                value={`Phòng ${deptName || 'Bộ phận'} (Áp dụng nội bộ phòng ban)`}
                disabled
              />
            </div>
          )}
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xóa bản tin nội bộ"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)} disabled={submitting}>
              Hủy
            </button>
            <button type="button" className="btn btn-danger" onClick={handleConfirmDelete} disabled={submitting}>
              {submitting ? 'Đang xóa...' : 'Xóa bản tin'}
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Bạn có chắc chắn muốn xóa bản tin <strong style={{ color: 'var(--text-primary)' }}>"{deleteTarget?.title || ''}"</strong>? Hành động này không thể hoàn tác.
        </p>
      </Modal>
    </div>
  );
};

export default AnnouncementManagement;
