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
  const [selectedCategory, setSelectedCategory] = useState('all');

  const PRESET_TEMPLATES = [
    { key: 'INSURANCE_RATE', name: 'Tỷ lệ trích Bảo hiểm bắt buộc (BHXH/YT/TN)', value: 10.5, valueType: 'percentage', category: 'insurance', description: 'Tổng tỷ lệ khấu trừ BHXH (8%) + BHYT (1.5%) + BHTN (1%) của người lao động (10.5%)' },
    { key: 'INSURANCE_MIN_DAYS', name: 'Số ngày công tối thiểu trích Bảo hiểm', value: 14, valueType: 'number', category: 'insurance', description: 'Số ngày công hưởng lương tối thiểu trong tháng để áp dụng trích đóng bảo hiểm (14 ngày)' },
    { key: 'OVERTIME_WEEKDAY_MULTIPLIER', name: 'Hệ số OT Ngày thường', value: 1.5, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ vào ngày thường (1.5x = 150%)' },
    { key: 'OVERTIME_WEEKEND_MULTIPLIER', name: 'Hệ số OT Cuối tuần', value: 2.0, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ vào ngày nghỉ cuối tuần (2.0x = 200%)' },
    { key: 'OVERTIME_HOLIDAY_MULTIPLIER', name: 'Hệ số OT Ngày lễ / Tết', value: 3.0, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ vào ngày lễ, Tết (3.0x = 300%)' },
    { key: 'LATE_PENALTY_TIER_1', name: 'Phạt đi trễ Mức 1 (6 - 15 phút)', value: 20000, valueType: 'number', category: 'penalty', description: 'Mức phạt kỷ luật khi đi trễ từ 6 đến 15 phút (VNĐ/lần)' },
    { key: 'LATE_PENALTY_TIER_2', name: 'Phạt đi trễ Mức 2 (16 - 30 phút)', value: 50000, valueType: 'number', category: 'penalty', description: 'Mức phạt kỷ luật khi đi trễ từ 16 đến 30 phút (VNĐ/lần)' },
    { key: 'LATE_PENALTY_TIER_3', name: 'Phạt đi trễ Mức 3 (> 30 phút)', value: 100000, valueType: 'number', category: 'penalty', description: 'Mức phạt kỷ luật khi đi trễ trên 30 phút (VNĐ/lần)' },
    { key: 'STANDARD_WORK_HOURS', name: 'Giờ làm việc tiêu chuẩn / ngày', value: 8, valueType: 'number', category: 'attendance', description: 'Số giờ làm việc hành chính tiêu chuẩn trong 1 ngày (8 giờ)' },
    { key: 'LUNCH_ALLOWANCE_MONTHLY', name: 'Phụ cấp ăn trưa định mức', value: 730000, valueType: 'number', category: 'allowance', description: 'Phụ cấp tiền ăn giữa ca cố định hàng tháng (VNĐ/tháng)' },
  ];

  const handleOpenPreset = (preset) => {
    setFormData({
      _id: null,
      key: preset.key,
      name: preset.name,
      value: preset.value,
      valueType: preset.valueType,
      category: preset.category,
      description: preset.description,
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
      isActive: true
    });
    setIsEdit(false);
    setShowModal(true);
  };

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
      overtime: 'Làm thêm giờ (OT)',
      allowance: 'Phụ cấp',
      deduction: 'Khấu trừ',
      penalty: 'Mức phạt vi phạm',
      insurance: 'Bảo hiểm (BHXH/YT/TN)',
      tax: 'Thuế TNCN',
      payroll: 'Lương chung'
    };
    return map[cat] || cat;
  };

  const getCategoryStyle = (cat) => {
    const styles = {
      insurance: { bg: 'rgba(37, 99, 235, 0.08)', color: '#2563eb', border: 'rgba(37, 99, 235, 0.2)' },
      overtime: { bg: 'rgba(124, 58, 237, 0.08)', color: '#7c3aed', border: 'rgba(124, 58, 237, 0.2)' },
      allowance: { bg: 'rgba(16, 185, 129, 0.08)', color: '#059669', border: 'rgba(16, 185, 129, 0.2)' },
      penalty: { bg: 'rgba(239, 68, 68, 0.08)', color: '#dc2626', border: 'rgba(239, 68, 68, 0.2)' },
      deduction: { bg: 'rgba(245, 158, 11, 0.08)', color: '#d97706', border: 'rgba(245, 158, 11, 0.2)' },
    };
    return styles[cat] || { bg: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: 'var(--border-color)' };
  };

  const activeCount = configs.filter(c => c.isActive).length;
  const filteredConfigs = selectedCategory === 'all'
    ? configs
    : configs.filter(c => {
        if (selectedCategory === 'penalty_deduction') return c.category === 'penalty' || c.category === 'deduction';
        return c.category === selectedCategory;
      });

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
      render: (cfg) => {
        const cStyle = getCategoryStyle(cfg.category);
        return (
          <span 
            style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '3px 9px',
              borderRadius: '6px',
              background: cStyle.bg,
              color: cStyle.color,
              border: `1px solid ${cStyle.border}`
            }}
          >
            {translateCategory(cfg.category)}
          </span>
        );
      }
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

  return (
    <div className="page-container" style={{ padding: '20px 24px', width: '100%' }}>
      {/* 1. SaaS Hero Panel (Clean, no duplicate button) */}
      <div className="saas-hero-panel" style={{ padding: '18px 22px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="saas-hero-badge">
              <LuSettings size={13} />
              <span>Cấu Hình Tham Số & Quy Tắc Lương</span>
            </div>
            <h1 className="saas-hero-title" style={{ marginBottom: '4px' }}>
              Cấu hình tham số tính lương & Mức phạt
            </h1>
            <p className="saas-hero-subtitle" style={{ margin: 0 }}>
              Thiết lập tỷ lệ trích nộp BHXH, BHYT, BHTN, hệ số làm thêm giờ (OT), định mức phụ cấp và quy tắc xử phạt đi muộn toàn doanh nghiệp.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger-border)', borderRadius: '8px', color: 'var(--status-danger-text)', fontSize: '13px', marginBottom: '16px' }}>
          <span>{error}</span>
        </div>
      )}

      {/* 2. SaaS Operational Metric Grid (Standardized Terminology) */}
      <div className="saas-metric-grid" style={{ marginBottom: '16px' }}>
        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Tổng số tham số</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb' }}>
              <LuSettings size={18} />
            </div>
          </div>
          <div className="saas-metric-value">{configs.length} <span className="saas-metric-unit">tham số</span></div>
          <div className="saas-metric-sub">Bao gồm BHXH, OT, Phụ cấp & Mức phạt</div>
        </div>

        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Tham số đang hiệu lực</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <LuCheck size={18} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#059669' }}>{activeCount} <span className="saas-metric-unit">tham số</span></div>
          <div className="saas-metric-sub">Đang áp dụng trong kỳ lương hiện hành</div>
        </div>

        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Phương thức tính lương</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
              <LuShieldCheck size={18} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#2563eb', fontSize: '16px', lineHeight: 1.3 }}>Công thức tính lương động</div>
          <div className="saas-metric-sub">Tự động đồng bộ vào bảng lương tháng</div>
        </div>

        <div className="saas-metric-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="saas-metric-label">Phạm vi áp dụng</span>
            <div className="saas-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <LuLayers size={18} />
            </div>
          </div>
          <div className="saas-metric-value" style={{ color: '#d97706', fontSize: '16px', lineHeight: 1.3 }}>Toàn bộ nhân viên</div>
          <div className="saas-metric-sub">Chuẩn hóa theo quy chế doanh nghiệp</div>
        </div>
      </div>

      {/* 3. Dense Data Table in SaaS Card with SINGLE Action Button in Header */}
      <div className="saas-card" style={{ padding: '18px 20px' }}>
        <div
          className="saas-card-header"
          style={{
            marginBottom: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <h3 className="saas-card-title" style={{ margin: 0 }}>Danh mục tham số cấu hình bảng lương</h3>
          </div>

          <button 
            type="button"
            className="btn btn-primary"
            onClick={() => handleOpenModal()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '8px',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.2)'
            }}
          >
            <LuPlus size={15} />
            <span>Thêm tham số cấu hình</span>
          </button>
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '14px' }}>
          {[
            { id: 'all', label: `Tất cả (${configs.length})` },
            { id: 'insurance', label: 'Bảo hiểm (BHXH/BHYT/BHTN)' },
            { id: 'overtime', label: 'Làm thêm giờ (OT)' },
            { id: 'allowance', label: 'Phụ cấp' },
            { id: 'penalty_deduction', label: 'Mức phạt & Khấu trừ' },
            { id: 'attendance', label: 'Chấm công' },
          ].map(tab => {
            const isTabActive = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                style={{
                  padding: '5px 12px',
                  fontSize: '12px',
                  fontWeight: isTabActive ? 600 : 500,
                  borderRadius: '6px',
                  border: isTabActive ? '1px solid rgba(37, 99, 235, 0.35)' : '1px solid var(--border-color)',
                  background: isTabActive ? 'rgba(37, 99, 235, 0.08)' : 'var(--bg-secondary)',
                  color: isTabActive ? '#2563eb' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <LoadingState message="Đang tải danh mục tham số..." minHeight="140px" />
        ) : filteredConfigs.length === 0 ? (
          <div
            style={{
              border: '1px dashed var(--border-color)',
              borderRadius: '10px',
              padding: '20px',
              background: 'var(--bg-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h4 style={{ margin: '0 0 3px', fontSize: '13.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Chưa có tham số cấu hình nào trong nhóm này
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                  Chọn nhanh một mẫu tham số tiêu chuẩn bên dưới hoặc nhấn nút <strong>"Thêm tham số cấu hình"</strong> ở góc phải để thiết lập mới.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '10px' }}>
              {PRESET_TEMPLATES.map((preset) => {
                const cStyle = getCategoryStyle(preset.category);
                return (
                  <div
                    key={preset.key}
                    onClick={() => handleOpenPreset(preset)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      transition: 'border-color 0.15s ease, transform 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = '#3b82f6';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--border-color)';
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 600, padding: '1px 6px', borderRadius: '4px', background: cStyle.bg, color: cStyle.color }}>
                        {translateCategory(preset.category)}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#2563eb' }}>
                        {formatValueDisplay(preset.value, preset.valueType)}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
                      {preset.name}
                    </div>
                    <div style={{ fontSize: '11px', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                      + Khởi tạo {preset.key}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <DataTable 
            columns={columns}
            data={filteredConfigs}
            loading={loading}
            emptyTitle="Chưa có cấu hình lương nào"
            emptyDescription="Nhấn 'Thêm tham số cấu hình' để tạo tham số tính lương."
          />
        )}
      </div>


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
              <option value="insurance">Bảo hiểm (BHXH / BHYT / BHTN)</option>
              <option value="overtime">Làm thêm giờ (Overtime - OT)</option>
              <option value="allowance">Phụ cấp (Allowance)</option>
              <option value="penalty">Mức phạt vi phạm / Đi muộn (Penalty)</option>
              <option value="deduction">Khấu trừ cố định (Deduction)</option>
              <option value="attendance">Quy chuẩn chấm công (Attendance)</option>
              <option value="tax">Thuế TNCN (Tax)</option>
              <option value="payroll">Tham số lương chung (Payroll)</option>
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
