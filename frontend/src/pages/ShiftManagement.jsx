import React, { useState, useEffect } from 'react';
import { 
  LuClock, 
  LuPlus, 
  LuPencil, 
  LuTrash2, 
  LuTimer, 
  LuSun, 
  LuMoon, 
  LuShieldCheck, 
  LuLayers
} from 'react-icons/lu';
import api from '../services/api';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

const ShiftManagement = () => {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Dialog state
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, shift: null });

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    startTime: '',
    endTime: '',
    breakStartTime: '',
    breakEndTime: '',
    workingHours: 8,
    gracePeriodMinutes: 5,
    isActive: true,
    description: ''
  });

  const fetchShifts = async () => {
    try {
      setLoading(true);
      const res = await api.get('/shifts');
      setShifts(res.data || []);
    } catch (err) {
      console.error('Error fetching shifts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShifts();
  }, []);

  const handleCreate = () => {
    setEditingShift(null);
    setError('');
    setFormData({
      name: '',
      code: '',
      startTime: '08:00',
      endTime: '17:00',
      breakStartTime: '12:00',
      breakEndTime: '13:00',
      workingHours: 8,
      gracePeriodMinutes: 5,
      isActive: true,
      description: ''
    });
    setShowModal(true);
  };

  const handleEdit = (shift) => {
    setEditingShift(shift);
    setError('');
    setFormData({
      name: shift.name,
      code: shift.code,
      startTime: shift.startTime,
      endTime: shift.endTime,
      breakStartTime: shift.breakStartTime || '',
      breakEndTime: shift.breakEndTime || '',
      workingHours: shift.workingHours || 8,
      gracePeriodMinutes: shift.gracePeriodMinutes || 5,
      isActive: shift.isActive !== undefined ? shift.isActive : true,
      description: shift.description || ''
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (editingShift) {
        await api.put(`/shifts/${editingShift._id}`, formData);
      } else {
        await api.post('/shifts', formData);
      }
      setShowModal(false);
      await fetchShifts();
    } catch (err) {
      setError(err.response?.data?.message || 'Có lỗi xảy ra khi lưu ca làm việc');
    } finally {
      setSubmitting(false);
    }
  };

  const executeDeleteShift = async () => {
    if (!deleteConfirm.shift) return;
    try {
      await api.delete(`/shifts/${deleteConfirm.shift._id}`);
      setDeleteConfirm({ isOpen: false, shift: null });
      await fetchShifts();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi xóa ca làm việc');
    }
  };

  const activeCount = shifts.filter(s => s.isActive).length;

  const columns = [
    {
      header: 'Tên Ca & Mã Ca',
      key: 'name',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{row.name}</strong>
          <span style={{ fontSize: '11px', color: 'var(--brand-primary)', fontWeight: 600 }}>
            Mã: {row.code}
          </span>
        </div>
      )
    },
    {
      header: 'Khung giờ làm việc',
      key: 'time',
      render: (row) => (
        <div style={{ fontSize: '13px' }}>
          <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
            {row.startTime} ➔ {row.endTime}
          </strong>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Nghỉ giữa ca: {row.breakStartTime ? `${row.breakStartTime} – ${row.breakEndTime}` : 'Không nghỉ'}
          </div>
        </div>
      )
    },
    {
      header: 'Số giờ công',
      key: 'workingHours',
      render: (row) => (
        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          {row.workingHours} giờ
        </span>
      )
    },
    {
      header: 'Dung sai trễ (Grace)',
      key: 'gracePeriodMinutes',
      render: (row) => (
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          {row.gracePeriodMinutes || 0} phút
        </span>
      )
    },
    {
      header: 'Tính chất ca',
      key: 'overnight',
      render: (row) => {
        const isOvernight = row.isOvernight || (row.startTime && row.endTime && row.startTime > row.endTime);
        return (
          <span 
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              background: isOvernight ? 'rgba(139, 92, 246, 0.12)' : 'rgba(59, 130, 246, 0.12)',
              color: isOvernight ? '#8b5cf6' : 'var(--brand-primary)',
              border: `1px solid ${isOvernight ? 'rgba(139, 92, 246, 0.25)' : 'rgba(59, 130, 246, 0.25)'}`
            }}
          >
            {isOvernight ? <LuMoon size={12} /> : <LuSun size={12} />}
            {isOvernight ? 'Ca đêm / Qua ngày' : 'Ca ngày'}
          </span>
        );
      }
    },
    {
      header: 'Trạng thái',
      key: 'isActive',
      render: (row) => (
        <StatusBadge 
          status={row.isActive ? 'active' : 'locked'} 
          text={row.isActive ? 'Đang hoạt động' : 'Tạm ngưng'} 
          size="sm"
        />
      )
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (row) => (
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '3px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            onClick={() => handleEdit(row)}
            title="Sửa ca làm việc"
          >
            <LuPencil size={12} />
            <span>Sửa</span>
          </button>
          <button
            type="button"
            className="btn btn-danger"
            style={{ padding: '3px 8px', fontSize: '11px', height: '28px', display: 'inline-flex', alignItems: 'center' }}
            onClick={() => setDeleteConfirm({ isOpen: true, shift: row })}
            title="Xóa ca làm việc"
          >
            <LuTrash2 size={12} />
          </button>
        </div>
      )
    }
  ];

  const actionButtons = (
    <button 
      type="button"
      className="btn btn-primary"
      onClick={handleCreate}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
    >
      <LuPlus size={14} />
      <span>Thêm ca mới</span>
    </button>
  );

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. Header */}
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
            <LuClock style={{ color: 'var(--brand-primary)' }} />
            Quản lý Ca làm việc (Shifts)
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Thiết lập danh mục ca làm việc tiêu chuẩn, dung sai đi muộn (grace period) và thời gian nghỉ giữa ca
          </p>
        </div>

        <button 
          type="button"
          className="btn btn-primary"
          onClick={handleCreate}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
        >
          <LuPlus size={15} />
          <span>Thêm ca làm việc mới</span>
        </button>
      </div>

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
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tổng số ca làm việc
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {shifts.length} ca
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Ca đang hoạt động
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {activeCount} ca
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Dung sai chuẩn (Grace)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--brand-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            5 phút
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Thời lượng chuẩn
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-secondary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            8.0 giờ / công
          </div>
        </div>
      </div>

      {/* 3. Dense Data Table */}
      <DataTable 
        columns={columns}
        data={shifts}
        loading={loading}
        actions={actionButtons}
        emptyTitle="Chưa có ca làm việc nào"
        emptyDescription="Nhấn 'Thêm ca làm việc mới' để bắt đầu tạo ca làm việc."
      />

      {/* 4. Modal: Create / Edit Shift */}
      <Modal
        isOpen={showModal}
        onClose={() => !submitting && setShowModal(false)}
        title={editingShift ? 'Chỉnh sửa Ca làm việc' : 'Thêm Ca làm việc Mới'}
        maxWidth="540px"
      >
        <form onSubmit={handleSubmit}>
          {error && (
            <div style={{ padding: '8px 12px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '6px', color: 'var(--status-danger-text)', fontSize: '12px', marginBottom: '14px' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Tên ca làm việc <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                placeholder="VD: Ca Sáng Chuẩn"
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                required 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mã ca (Viết hoa không dấu) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                placeholder="VD: MORNING_01"
                value={formData.code} 
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })} 
                required 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Giờ bắt đầu <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={formData.startTime} 
                onChange={(e) => setFormData({ ...formData, startTime: e.target.value })} 
                required 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Giờ kết thúc <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={formData.endTime} 
                onChange={(e) => setFormData({ ...formData, endTime: e.target.value })} 
                required 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Bắt đầu nghỉ trưa/giữa ca
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={formData.breakStartTime} 
                onChange={(e) => setFormData({ ...formData, breakStartTime: e.target.value })} 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Kết thúc nghỉ trưa/giữa ca
              </label>
              <input 
                className="form-input" 
                type="time" 
                value={formData.breakEndTime} 
                onChange={(e) => setFormData({ ...formData, breakEndTime: e.target.value })} 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Số giờ tính công (giờ) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="number" 
                step="0.5" 
                min="1" 
                max="24"
                value={formData.workingHours} 
                onChange={(e) => setFormData({ ...formData, workingHours: Number(e.target.value) })} 
                required 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Dung sai trễ (phút) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                className="form-input" 
                type="number" 
                min="0" 
                max="60"
                value={formData.gracePeriodMinutes} 
                onChange={(e) => setFormData({ ...formData, gracePeriodMinutes: Number(e.target.value) })} 
                required 
              />
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Mô tả thêm
            </label>
            <textarea 
              className="form-input" 
              rows={2}
              placeholder="Ghi chú về đối tượng áp dụng ca này..."
              value={formData.description} 
              onChange={(e) => setFormData({ ...formData, description: e.target.value })} 
            />
          </div>

          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
              />
              <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                Kích hoạt ca làm việc này
              </span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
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
              {submitting ? 'Đang lưu...' : (editingShift ? 'Cập nhật ca' : 'Tạo ca làm việc')}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Confirmation Dialog for Delete Shift */}
      <ConfirmationDialog
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, shift: null })}
        onConfirm={executeDeleteShift}
        title="Xác nhận xóa ca làm việc"
        message={`Bạn có chắc chắn muốn xóa ca làm việc "${deleteConfirm.shift?.name}" (${deleteConfirm.shift?.code})? Thao tác này có thể ảnh hưởng đến các bảng phân ca liên quan.`}
        confirmText="Xóa ca làm việc"
        confirmTone="danger"
      />
    </div>
  );
};

export default ShiftManagement;
