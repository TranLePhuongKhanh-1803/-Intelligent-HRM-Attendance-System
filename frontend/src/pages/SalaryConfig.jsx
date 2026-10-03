import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  LuPlus, 
  LuPencil, 
  LuTrash2, 
  LuSettings, 
  LuShieldCheck, 
  LuCheck, 
  LuX,
  LuLayers
} from 'react-icons/lu';
import api from '../services/api';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { LoadingState } from '../components/common/LoadingState';

const SalaryConfig = () => {
  const { user } = useAuth();
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null });

  const [formData, setFormData] = useState({
    _id: null,
    key: '',
    name: '',
    value: '',
    valueType: 'number',
    category: 'payroll',
    description: '',
    effectiveFrom: '',
    effectiveTo: '',
    isActive: true
  });

  const [isEdit, setIsEdit] = useState(false);

  useEffect(() => {
    fetchConfigs();
  }, []);

  const fetchConfigs = async () => {
    try {
      setLoading(true);
      const res = await api.get('/salary-config');
      setConfigs(res.data || []);
    } catch (err) {
      setError('Lỗi khi tải cấu hình lương');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (config = null) => {
    if (config) {
      setFormData({
        _id: config._id,
        key: config.key,
        name: config.name,
        value: config.value,
        valueType: config.valueType,
        category: config.category,
        description: config.description || '',
        effectiveFrom: config.effectiveFrom ? config.effectiveFrom.split('T')[0] : '',
        effectiveTo: config.effectiveTo ? config.effectiveTo.split('T')[0] : '',
        isActive: config.isActive
      });
      setIsEdit(true);
    } else {
      setFormData({
        _id: null,
        key: '',
        name: '',
        value: '',
        valueType: 'number',
        category: 'payroll',
        description: '',
        effectiveFrom: new Date().toISOString().split('T')[0],
        effectiveTo: '',
        isActive: true
      });
      setIsEdit(false);
    }
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...formData };
      if (!payload.effectiveTo) payload.effectiveTo = null;

      if (isEdit) {
        await api.put(`/salary-config/${formData._id}`, payload);
      } else {
        await api.post('/salary-config', payload);
      }
      setShowModal(false);
      fetchConfigs();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra');
    }
  };

  const executeDeactivate = async () => {
    if (!deleteConfirm.id) return;
    try {
      await api.delete(`/salary-config/${deleteConfirm.id}`);
      setDeleteConfirm({ isOpen: false, id: null });
      fetchConfigs();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra');
    }
  };

  const formatValueDisplay = (val, type) => {
    if (type === 'percentage') return `${val}%`;
    if (type === 'number') {
      if (val >= 1000) return Number(val).toLocaleString('vi-VN') + ' VNĐ';
      return val;
    }
    if (type === 'boolean') return val ? 'Có' : 'Không';
    return val;
  };

  const translateCategory = (cat) => {
    const map = {
      attendance: 'Chấm công',
      overtime: 'Làm thêm giờ',
      allowance: 'Phụ cấp',
      deduction: 'Khấu trừ',
      insurance: 'Bảo hiểm',
      tax: 'Thuế TNCN',
      payroll: 'Lương chung'
    };
    return map[cat] || cat;
  };

  const activeCount = configs.filter(c => c.isActive).length;

  const columns = [
    {
      header: 'Tên tham số & Mã Key',
      key: 'name',
      render: (cfg) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{cfg.name}</strong>
          <span style={{ fontSize: '11px', color: 'var(--brand-primary)', fontFamily: 'monospace' }}>
            {cfg.key}
          </span>
        </div>
      )
    },
    {
      header: 'Phân nhóm',
      key: 'category',
      render: (cfg) => (
        <span 
          style={{
            fontSize: '11px',
            fontWeight: 600,
            padding: '2px 8px',
            borderRadius: '4px',
            background: 'var(--bg-elevated)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)'
          }}
        >
          {translateCategory(cfg.category)}
        </span>
      )
    },
    {
      header: 'Giá trị thiết lập',
      key: 'value',
      render: (cfg) => (
        <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', fontSize: '13px' }}>
          {formatValueDisplay(cfg.value, cfg.valueType)}
        </strong>
      )
    },
    {
      header: 'Hiệu lực áp dụng',
      key: 'effective',
      render: (cfg) => (
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          <div>Từ: {new Date(cfg.effectiveFrom).toLocaleDateString('vi-VN')}</div>
          <div style={{ color: 'var(--text-muted)' }}>
            Đến: {cfg.effectiveTo ? new Date(cfg.effectiveTo).toLocaleDateString('vi-VN') : 'Vô thời hạn'}
          </div>
        </div>
      )
    },
    {
      header: 'Trạng thái',
      key: 'isActive',
      render: (cfg) => (
        <StatusBadge 
          status={cfg.isActive ? 'active' : 'locked'} 
          text={cfg.isActive ? 'Đang áp dụng' : 'Đã ngừng'} 
          size="sm"
        />
      )
    },
    {
      header: 'Thao tác',
      key: 'actions',
      render: (cfg) => (
        <div style={{ display: 'flex', gap: '6px' }}>
          <button 
            type="button"
            className="btn btn-secondary" 
            style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center', gap: '4px' }} 
            onClick={() => handleOpenModal(cfg)}
            title="Sửa cấu hình"
          >
            <LuPencil size={12} />
            <span>Sửa</span>
          </button>
          {cfg.isActive && (
            <button 
              type="button"
              className="btn btn-danger" 
              style={{ padding: '3px 8px', fontSize: '11px', height: '26px', display: 'inline-flex', alignItems: 'center' }} 
              onClick={() => setDeleteConfirm({ isOpen: true, id: cfg._id })}
              title="Vô hiệu hóa cấu hình"
            >
              <LuTrash2 size={12} />
            </button>
          )}
        </div>
      )
    }
  ];

  const actionButton = (
    <button 
      type="button"
      className="btn btn-primary"
      onClick={() => handleOpenModal()}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '4px 12px', fontSize: '12px' }}
    >
      <LuPlus size={14} />
      <span>Thêm cấu hình mới</span>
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
            <LuSettings style={{ color: 'var(--brand-primary)' }} />
            Cấu Hình Lương Động (Salary Configuration)
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Quản lý các tham số, tỷ lệ BHXH, hệ số làm thêm giờ (OT) và định mức tính lương tự động
          </p>
        </div>

        <button 
          type="button"
          className="btn btn-primary"
          onClick={() => handleOpenModal()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontSize: '13px' }}
        >
          <LuPlus size={15} />
          <span>Thêm cấu hình</span>
        </button>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '6px', color: 'var(--status-danger-text)', fontSize: '13px', marginBottom: '16px' }}>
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
        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Tổng số tham số
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {configs.length} tham số
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Đang áp dụng (Active)
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--status-success-text)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
            {activeCount} tham số
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Động cơ tính toán
          </div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-primary)', marginTop: '4px' }}>
            Dynamic Engine
          </div>
        </div>
      </div>

      {/* 3. Dense Data Table */}
      <DataTable 
        columns={columns}
        data={configs}
        loading={loading}
        actions={actionButton}
        emptyTitle="Chưa có cấu hình lương nào"
        emptyDescription="Nhấn 'Thêm cấu hình mới' để tạo tham số tính lương."
      />

      {/* 4. Modal: Create / Edit Config */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={isEdit ? 'Chỉnh sửa Cấu hình Lương' : 'Thêm Cấu hình Lương Mới'}
        maxWidth="540px"
      >
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Mã cấu hình (KEY) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                type="text" 
                className="form-input" 
                style={{ fontFamily: 'monospace', textTransform: 'uppercase' }} 
                required 
                value={formData.key} 
                onChange={(e) => setFormData({...formData, key: e.target.value.toUpperCase().replace(/\s+/g, '_')})} 
                disabled={isEdit} 
                placeholder="VD: OVERTIME_RATE" 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Tên hiển thị <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                type="text" 
                className="form-input" 
                required 
                value={formData.name} 
                onChange={(e) => setFormData({...formData, name: e.target.value})} 
                placeholder="VD: Hệ số làm thêm giờ" 
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Giá trị (Value) <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input 
                type={formData.valueType === 'number' || formData.valueType === 'percentage' ? 'number' : 'text'} 
                step="any" 
                className="form-input" 
                required 
                value={formData.value} 
                onChange={(e) => setFormData({...formData, value: e.target.value})} 
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Loại giá trị
              </label>
              <select className="form-select" value={formData.valueType} onChange={(e) => setFormData({...formData, valueType: e.target.value})}>
                <option value="number">Số (Number / Tiền VNĐ)</option>
                <option value="percentage">Phần trăm (%)</option>
                <option value="string">Văn bản (String)</option>
                <option value="boolean">Đúng / Sai (Boolean)</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Phân nhóm (Category)
            </label>
            <select className="form-select" value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})}>
              <option value="attendance">Chấm công (Attendance)</option>
              <option value="overtime">Làm thêm giờ (Overtime)</option>
              <option value="allowance">Phụ cấp (Allowance)</option>
              <option value="deduction">Khấu trừ (Deduction)</option>
              <option value="insurance">Bảo hiểm (Insurance)</option>
              <option value="tax">Thuế TNCN (Tax)</option>
              <option value="payroll">Lương chung (Payroll)</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Áp dụng từ ngày <span style={{ color: 'var(--status-danger-text)' }}>*</span>
              </label>
              <input type="date" className="form-input" required value={formData.effectiveFrom} onChange={(e) => setFormData({...formData, effectiveFrom: e.target.value})} />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
                Đến ngày (Tùy chọn)
              </label>
              <input type="date" className="form-input" value={formData.effectiveTo} onChange={(e) => setFormData({...formData, effectiveTo: e.target.value})} />
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Mô tả chi tiết
            </label>
            <textarea className="form-input" rows={2} value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} placeholder="Ghi chú về công thức hoặc điều khoản áp dụng..." />
          </div>

          {isEdit && (
            <div style={{ marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="checkbox" 
                id="isActiveCheck" 
                checked={formData.isActive} 
                onChange={(e) => setFormData({...formData, isActive: e.target.checked})} 
                style={{ width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }} 
              />
              <label htmlFor="isActiveCheck" style={{ margin: 0, cursor: 'pointer', fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                Đang hoạt động (Kích hoạt)
              </label>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)} style={{ fontSize: '13px' }}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" style={{ fontSize: '13px' }}>
              {isEdit ? 'Cập nhật cấu hình' : 'Lưu cấu hình'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Confirmation Dialog for Deactivate */}
      <ConfirmationDialog
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, id: null })}
        onConfirm={executeDeactivate}
        title="Xác nhận vô hiệu hóa cấu hình"
        message="Bạn có chắc muốn vô hiệu hóa cấu hình này? Dữ liệu bảng lương lịch sử vẫn sẽ được bảo toàn nguyên vẹn."
        confirmText="Vô hiệu hóa"
        confirmTone="danger"
      />
    </div>
  );
};

export default SalaryConfig;
