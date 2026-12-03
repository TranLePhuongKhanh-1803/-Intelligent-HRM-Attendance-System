import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  FiUser,
  FiMail, 
  FiPhone, 
  FiMapPin, 
  FiBriefcase, 
  FiCamera, 
  FiCheckCircle, 
  FiShield,
  FiLock,
  FiEdit,
  FiX,
  FiCreditCard,
  FiHash,
  FiUserCheck,
  FiCalendar,
  FiFileText,
  FiAward
} from 'react-icons/fi';
import { LuQrCode } from 'react-icons/lu';
import api from '../services/api';
import PersonalQRModal from '../components/common/PersonalQRModal';
import './ProfilePage.css';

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

const CONTRACT_TYPE_LABELS = {
  'Probation': 'Thử việc (2 tháng)',
  '1 Year': 'HĐLĐ 1 năm',
  'Definite_1Y': 'HĐLĐ 1 năm',
  '3 Years': 'HĐLĐ 3 năm',
  'Definite_3Y': 'HĐLĐ 3 năm',
  'Indefinite': 'Không xác định thời hạn',
  'Freelance': 'Hợp đồng Cộng tác viên'
};

const isFilled = (value) => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'object') return Boolean(value.name || value._id || Object.keys(value).length > 0);
  return Boolean(value);
};

const PROFILE_COMPLETION_FIELDS = [
  { key: 'name', label: 'Họ tên', weight: 15 },
  { key: 'email', label: 'Email', weight: 15 },
  { key: 'phone', label: 'Số điện thoại', weight: 15 },
  { key: 'address', label: 'Địa chỉ', weight: 15 },
  { key: 'department', label: 'Phòng ban', weight: 10 },
  { key: 'bankName', label: 'Ngân hàng', weight: 10 },
  { key: 'bankAccountNo', label: 'Số tài khoản', weight: 10 },
  { key: 'hasFaceData', label: 'Sinh trắc học Face ID', weight: 10 },
];

const calculateProfileCompletion = (user) => {
  if (!user) return { percent: 0, missing: [] };

  const totalWeight = PROFILE_COMPLETION_FIELDS.reduce((sum, item) => sum + item.weight, 0);
  let completedWeight = 0;
  const missing = [];

  for (const item of PROFILE_COMPLETION_FIELDS) {
    if (isFilled(user[item.key])) {
      completedWeight += item.weight;
    } else {
      missing.push(item.label);
    }
  }

  return {
    percent: totalWeight ? Math.round((completedWeight / totalWeight) * 100) : 0,
    missing
  };
};

const ProfilePage = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { percent: profileCompletion, missing: missingFields } = calculateProfileCompletion(user);
  
  // Update Profile Modal States
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileData, setProfileData] = useState({ name: '', email: '', phone: '', address: '', bankName: '', bankAccountNo: '', bankAccountName: '' });
  const [profileUpdating, setProfileUpdating] = useState(false);

  // Avatar Modal States
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [avatarData, setAvatarData] = useState({ avatar: '' });
  const [avatarUpdating, setAvatarUpdating] = useState(false);

  // Change Password Modal States
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordData, setPasswordData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordUpdating, setPasswordUpdating] = useState(false);

  // Personal QR Modal State
  const [showQrModal, setShowQrModal] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileData({ 
        name: user.name || '', 
        email: user.email || '', 
        phone: user.phone || '', 
        address: user.address || '',
        bankName: user.bankName || '',
        bankAccountNo: user.bankAccountNo || '',
        bankAccountName: user.bankAccountName || ''
      });
      setAvatarData({ avatar: user.avatar || '' });
    }
  }, [user]);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileUpdating(true);
    try {
      await api.put('/auth/me', profileData);
      await refreshUser();
      setShowProfileModal(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi cập nhật thông tin.');
    } finally {
      setProfileUpdating(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      return alert('Mật khẩu mới không khớp!');
    }
    setPasswordUpdating(true);
    try {
      await api.put('/auth/me', { password: passwordData.newPassword, currentPassword: passwordData.currentPassword });
      alert('Đổi mật khẩu thành công!');
      setShowPasswordModal(false);
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi đổi mật khẩu.');
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleUpdateAvatar = async (e) => {
    e.preventDefault();
    if (!avatarData.avatar) return alert('Vui lòng chọn ảnh!');
    setAvatarUpdating(true);
    try {
      await api.put('/auth/me', { avatar: avatarData.avatar });
      await refreshUser();
      setShowAvatarModal(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi đổi ảnh đại diện.');
    } finally {
      setAvatarUpdating(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 300;
        const MAX_HEIGHT = 300;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setAvatarData({ avatar: dataUrl });
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const renderEmployeeId = (employeeCode) => employeeCode || 'NV260001';

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Chưa xác định';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return 'Chưa xác định';
    return `${('0' + (d.getMonth() + 1)).slice(-2)}/${d.getFullYear()}`;
  };

  const resolveDepartmentName = () => {
    if (typeof user?.department === 'object' && user?.department?.name) {
      return user.department.name;
    }
    if (typeof user?.department === 'string' && user.department.trim()) {
      return user.department === 'IT' ? 'Phát triển phần mềm (IT)' : user.department;
    }
    return 'Chưa phân bổ';
  };

  const resolvePositionName = () => {
    if (typeof user?.position === 'object' && user?.position?.name) {
      return user.position.name;
    }
    if (typeof user?.position === 'string' && user.position.trim() && !/^[0-9a-fA-F]{24}$/.test(user.position)) {
      return user.position;
    }
    if (user?.role === 'admin') return 'Quản Trị Hệ Thống';
    if (user?.role === 'manager') return 'Trưởng Phòng Ban';
    return 'Nhân Viên Chính Thức';
  };

  const resolveRoleBadge = () => {
    if (user?.role === 'admin') return 'Super Admin';
    if (user?.role === 'manager') return 'Quản lý (Manager)';
    return 'Nhân viên (Employee)';
  };

  if (!user) return <div className="loading-spinner"><div className="spinner"></div></div>;

  return (
    <div className="profile-page-wrap">
      <div className="profile-header">
        <div>
          <div className="profile-breadcrumb">
            Hệ thống &rsaquo; <span>Hồ sơ nhân sự cá nhân</span>
          </div>
          <h2 className="profile-header-title">Hồ sơ nhân viên</h2>
        </div>
        <div className="profile-header-badges">
          <span className="badge badge-success" style={{ fontSize: '12px', padding: '6px 14px', letterSpacing: '0.4px' }}>
            ● ĐANG HOẠT ĐỘNG
          </span>
        </div>
      </div>

      <div className="profile-main-card">
        {/* Left Column - Avatar & Core Identity */}
        <div className="profile-left-col">
          <div className="profile-avatar-wrapper">
            {user.avatar ? (
              <img src={user.avatar} alt="Avatar" className="profile-avatar" />
            ) : (
              <div className="profile-avatar">
                {user.name?.charAt(0)?.toUpperCase()}
              </div>
            )}
            <button
              type="button"
              className="profile-avatar-edit"
              onClick={() => setShowAvatarModal(true)}
              title="Cập nhật ảnh đại diện"
            >
              <FiCamera size={17} />
            </button>
          </div>

          <h3 className="profile-name">{user.name}</h3>
          <div className="profile-role">{resolvePositionName()}</div>
          <div className="profile-dept-pill">
            <FiBriefcase size={13} />
            <span>Phòng {resolveDepartmentName()}</span>
          </div>

          <div className="profile-stats-row">
            <div className="profile-stat-box">
              <div className="profile-stat-box-label">Mã định danh</div>
              <div className="profile-stat-box-value code">{renderEmployeeId(user.employeeCode)}</div>
            </div>
            <div className="profile-stat-box">
              <div className="profile-stat-box-label">Gia nhập</div>
              <div className="profile-stat-box-value">{formatDate(user.createdAt)}</div>
            </div>
          </div>

          <div className="profile-left-actions">
            <button className="profile-btn profile-btn-primary full-width" onClick={() => setShowProfileModal(true)}>
              <FiEdit size={15} /> Chỉnh sửa hồ sơ
            </button>
            <button className="profile-btn profile-btn-outline full-width" onClick={() => setShowQrModal(true)}>
              <LuQrCode size={15} /> Thẻ QR Chấm công cá nhân
            </button>
            <button className="profile-btn profile-btn-outline full-width" onClick={() => setShowPasswordModal(true)}>
              <FiLock size={15} /> Đổi mật khẩu bảo mật
            </button>
          </div>
        </div>

        {/* Right Column - Structured 2-Column Enterprise Sections */}
        <div className="profile-right-col">
          {/* Section 1: Thông tin cá nhân & công tác */}
          <div className="profile-section-block">
            <div className="profile-section-header">
              <span className="profile-section-title">1. Thông tin Cá nhân & Công tác</span>
              <span className="profile-role-chip">{resolveRoleBadge()}</span>
            </div>

            <div className="profile-details-grid">
              <div className="profile-field-card">
                <div className="profile-field-icon"><FiUser /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Họ và tên</div>
                  <div className="profile-field-value">{user.name}</div>
                </div>
              </div>

              <div className="profile-field-card">
                <div className="profile-field-icon"><FiMail /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Email công việc</div>
                  <div className="profile-field-value">{user.email}</div>
                </div>
              </div>

              <div className="profile-field-card">
                <div className="profile-field-icon"><FiPhone /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Số điện thoại</div>
                  <div className={`profile-field-value ${!user.phone ? 'muted' : ''}`}>
                    {user.phone || 'Chưa cập nhật'}
                  </div>
                </div>
              </div>

              <div className="profile-field-card">
                <div className="profile-field-icon"><FiBriefcase /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Phòng ban & Chức danh</div>
                  <div className="profile-field-value">
                    {resolveDepartmentName()} • {resolvePositionName()}
                  </div>
                </div>
              </div>

              <div className="profile-field-card span-2">
                <div className="profile-field-icon"><FiMapPin /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Địa chỉ thường trú / Liên hệ</div>
                  <div className={`profile-field-value ${!user.address ? 'muted' : ''}`}>
                    {user.address || 'Chưa cập nhật địa chỉ liên hệ'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Tài khoản ngân hàng nhận lương */}
          <div className="profile-section-block">
            <div className="profile-section-header">
              <span className="profile-section-title">2. Tài khoản Ngân hàng (Thụ hưởng lương)</span>
              {!user.bankAccountNo && (
                <button
                  type="button"
                  className="profile-inline-link"
                  onClick={() => setShowProfileModal(true)}
                >
                  + Cập nhật ngay
                </button>
              )}
            </div>

            <div className="profile-details-grid three-cols">
              <div className="profile-field-card">
                <div className="profile-field-icon"><FiCreditCard /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Ngân hàng</div>
                  <div className={`profile-field-value ${!user.bankName ? 'muted' : ''}`}>
                    {BANK_LIST.find(b => b.code === user.bankName)?.name || user.bankName || 'Chưa cập nhật'}
                  </div>
                </div>
              </div>

              <div className="profile-field-card">
                <div className="profile-field-icon"><FiHash /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Số tài khoản</div>
                  <div className={`profile-field-value mono ${!user.bankAccountNo ? 'muted' : ''}`}>
                    {user.bankAccountNo || 'Chưa cập nhật'}
                  </div>
                </div>
              </div>

              <div className="profile-field-card">
                <div className="profile-field-icon"><FiUserCheck /></div>
                <div className="profile-field-body">
                  <div className="profile-field-label">Chủ tài khoản</div>
                  <div className={`profile-field-value ${!user.bankAccountName ? 'muted' : ''}`}>
                    {user.bankAccountName || 'Chưa cập nhật'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: 3 Thẻ chỉ số nghiệp vụ thực tế */}
          <div className="profile-cards-bottom">
            <div className={`profile-bottom-card ${user.hasFaceData ? 'emerald' : 'orange'}`}>
              <div className="profile-bc-icon">
                <FiShield />
              </div>
              <div className="profile-bc-content">
                <div className="profile-bc-label">Sinh trắc học Face ID</div>
                <div className="profile-bc-value">
                  {user.hasFaceData ? 'Đã kích hoạt (512D)' : 'Chưa đăng ký mẫu'}
                </div>
                {!user.hasFaceData ? (
                  <button
                    type="button"
                    className="profile-bc-link"
                    onClick={() => navigate('/attendance')}
                  >
                    Đăng ký tại trang Chấm công &rarr;
                  </button>
                ) : (
                  <button
                    type="button"
                    className="profile-bc-link"
                    onClick={() => setShowQrModal(true)}
                  >
                    Xem thẻ QR dự phòng &rarr;
                  </button>
                )}
              </div>
            </div>

            <div className="profile-bottom-card indigo">
              <div className="profile-bc-icon">
                <FiFileText />
              </div>
              <div className="profile-bc-content">
                <div className="profile-bc-label">Diện hợp đồng & Quỹ phép</div>
                <div className="profile-bc-value">
                  {CONTRACT_TYPE_LABELS[user.contractType] || 'HĐLĐ Chính thức'}
                </div>
                <div className="profile-bc-sub">
                  Quỹ phép năm: <strong>{user.leaveQuota ?? 15} ngày</strong>
                </div>
              </div>
            </div>

            <div className="profile-bottom-card blue">
              <div className="profile-bc-icon">
                <FiCheckCircle />
              </div>
              <div className="profile-bc-content" style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="profile-bc-label">Mức độ hoàn thiện</div>
                  <strong style={{ fontSize: '14px', color: 'var(--accent-primary)' }}>{profileCompletion}%</strong>
                </div>
                <div className="profile-progress-track">
                  <div className="profile-progress-fill" style={{ width: `${profileCompletion}%` }} />
                </div>
                <div className="profile-bc-sub">
                  {missingFields.length === 0
                    ? 'Hồ sơ đã đầy đủ 100%'
                    : `Thiếu: ${missingFields.slice(0, 2).join(', ')}${missingFields.length > 2 ? '...' : ''}`}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {showProfileModal && (
        <div className="modal-overlay" onClick={() => setShowProfileModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h3 className="modal-title">Cập nhật thông tin cá nhân</h3>
              <button className="btn-icon" onClick={() => setShowProfileModal(false)}><FiX /></button>
            </div>
            <form onSubmit={handleUpdateProfile}>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label">Họ và tên *</label>
                <input 
                  className="form-input" 
                  value={profileData.name} 
                  onChange={(e) => setProfileData({ ...profileData, name: e.target.value })} 
                  pattern="^[a-zA-ZÀ-ỹ\s]+$" 
                  title="Tên chỉ được chứa chữ cái và khoảng trắng" 
                  required 
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: 14 }}>
                <div className="form-group">
                  <label className="form-label">Email *</label>
                  <input 
                    className="form-input" 
                    type="email" 
                    value={profileData.email} 
                    onChange={(e) => setProfileData({ ...profileData, email: e.target.value })} 
                    required 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Số điện thoại</label>
                  <input 
                    className="form-input" 
                    type="tel" 
                    placeholder="VD: 0912345678"
                    value={profileData.phone} 
                    onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })} 
                    pattern="^(0[3|5|7|8|9])[0-9]{8}$" 
                    title="Số điện thoại gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09" 
                  />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Địa chỉ liên hệ</label>
                <input 
                  className="form-input" 
                  type="text" 
                  placeholder="Nhập địa chỉ hiện tại..."
                  value={profileData.address} 
                  onChange={(e) => setProfileData({ ...profileData, address: e.target.value })} 
                />
              </div>
              <div style={{ borderTop: '1px dashed var(--border-color)', margin: '16px 0', paddingTop: 16 }}>
                <h4 style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                  Tài khoản ngân hàng nhận lương
                </h4>
                
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label className="form-label">Tên Ngân hàng</label>
                  <select 
                    className="form-select" 
                    value={profileData.bankName} 
                    onChange={(e) => setProfileData({
                      ...profileData,
                      bankName: e.target.value,
                      bankAccountName: profileData.bankAccountName || user.name?.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/Đ/g, "D").replace(/đ/g, "d")
                    })}
                  >
                    <option value="">-- Chọn ngân hàng --</option>
                    {BANK_LIST.map(bank => (
                      <option key={bank.code} value={bank.code}>{bank.name}</option>
                    ))}
                  </select>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Số tài khoản</label>
                    <input 
                      className="form-input" 
                      type="text" 
                      placeholder="Nhập số tài khoản" 
                      value={profileData.bankAccountNo} 
                      onChange={(e) => setProfileData({ ...profileData, bankAccountNo: e.target.value.replace(/\D/g, '') })} 
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Chủ tài khoản (Không dấu)</label>
                    <input 
                      className="form-input" 
                      type="text" 
                      placeholder="VD: LAM NHUT KHANG"
                      value={profileData.bankAccountName} 
                      onChange={(e) => setProfileData({ ...profileData, bankAccountName: e.target.value.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/Đ/g, "D").replace(/đ/g, "d") })} 
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer" style={{ marginTop: 20 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowProfileModal(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={profileUpdating}>
                  {profileUpdating ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="modal-overlay" onClick={() => setShowPasswordModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h3 className="modal-title">Đổi mật khẩu bảo mật</h3>
              <button className="btn-icon" onClick={() => setShowPasswordModal(false)}><FiX /></button>
            </div>
            <form onSubmit={handleUpdatePassword}>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Mật khẩu hiện tại *</label>
                <input 
                  className="form-input" 
                  type="password" 
                  value={passwordData.currentPassword} 
                  onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })} 
                  minLength={6}
                  required 
                />
              </div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Mật khẩu mới *</label>
                <input 
                  className="form-input" 
                  type="password" 
                  value={passwordData.newPassword} 
                  onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })} 
                  minLength={6}
                  required 
                />
              </div>
              <div className="form-group" style={{ marginBottom: 24 }}>
                <label className="form-label">Xác nhận mật khẩu mới *</label>
                <input 
                  className="form-input" 
                  type="password" 
                  value={passwordData.confirmPassword} 
                  onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })} 
                  minLength={6}
                  required 
                />
              </div>
              <div className="modal-footer" style={{ marginTop: 24 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPasswordModal(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={passwordUpdating}>
                  {passwordUpdating ? 'Đang lưu...' : 'Xác nhận đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Avatar Modal */}
      {showAvatarModal && (
        <div className="modal-overlay" onClick={() => setShowAvatarModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h3 className="modal-title">Cập nhật ảnh đại diện</h3>
              <button className="btn-icon" onClick={() => setShowAvatarModal(false)}><FiX /></button>
            </div>
            <form onSubmit={handleUpdateAvatar}>
              <div className="form-group" style={{ marginBottom: 24, textAlign: 'center' }}>
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginBottom: '16px', marginTop: '8px' }}>
                  <input 
                    type="file" 
                    accept="image/*" 
                    id="upload-avatar" 
                    style={{ display: 'none' }} 
                    onChange={handleFileSelect} 
                  />
                  <input 
                    type="file" 
                    accept="image/*" 
                    capture="user" 
                    id="capture-avatar" 
                    style={{ display: 'none' }} 
                    onChange={handleFileSelect} 
                  />
                  
                  <label htmlFor="upload-avatar" className="profile-btn profile-btn-outline" style={{ cursor: 'pointer', padding: '8px 16px', fontSize: '13px' }}>
                    Tải ảnh từ máy
                  </label>
                  <label htmlFor="capture-avatar" className="profile-btn profile-btn-outline" style={{ cursor: 'pointer', padding: '8px 16px', fontSize: '13px' }}>
                    Chụp trực tiếp
                  </label>
                </div>

                {avatarData.avatar && (
                  <div style={{ marginTop: '20px' }}>
                    <img 
                      src={avatarData.avatar} 
                      alt="Preview" 
                      style={{ 
                        width: '120px', 
                        height: '120px', 
                        borderRadius: '50%', 
                        objectFit: 'cover', 
                        border: '3px solid var(--accent-primary)',
                        margin: '0 auto'
                      }} 
                    />
                  </div>
                )}
              </div>
              <div className="modal-footer" style={{ marginTop: 20 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAvatarModal(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={avatarUpdating}>
                  {avatarUpdating ? 'Đang lưu...' : 'Lưu ảnh đại diện'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Personal Attendance QR Modal */}
      <PersonalQRModal isOpen={showQrModal} onClose={() => setShowQrModal(false)} />
    </div>
  );
};

export default ProfilePage;
